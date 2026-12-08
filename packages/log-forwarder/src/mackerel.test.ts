import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  forwardToMackerel,
  MACKEREL_OTLP_LOGS_ENDPOINT,
  MAX_ATTEMPTS,
} from "./mackerel";

const AT = Date.UTC(2026, 11, 8, 3, 0, 0);

const ITEM_WITH_EVENT = {
  event: null,
  eventTimestamp: AT,
  logs: [{ level: "info", message: [{ event: "admin.audit" }], timestamp: AT }],
  exceptions: [],
  diagnosticsChannelEvents: [],
  scriptName: "canshi-admin",
  outcome: "ok",
  executionModel: "stateless",
  truncated: false,
  cpuTime: 1,
  wallTime: 1,
} satisfies TraceItem;

const ITEM_WITHOUT_EVENT = {
  ...ITEM_WITH_EVENT,
  logs: [{ level: "log", message: ["hello"], timestamp: AT }],
} satisfies TraceItem;

let errorSpy: ReturnType<typeof vi.spyOn>;
let warnSpy: ReturnType<typeof vi.spyOn>;
let sleep: ReturnType<typeof vi.fn<(milliseconds: number) => Promise<void>>>;

beforeEach(() => {
  errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
  warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});
  sleep = vi.fn(async () => {});
});

afterEach(() => {
  vi.restoreAllMocks();
});

/** 呼ばれるたびに、渡した順に応答を返す fetch。最後の応答は繰り返す */
function fakeFetch(...responses: (() => Response | Promise<Response>)[]) {
  let call = 0;
  return vi.fn<typeof fetch>(async () => {
    const response = responses[Math.min(call, responses.length - 1)];
    call++;
    return response();
  });
}

function forward(fetcher: typeof fetch, apiKey: string | null = "key") {
  return forwardToMackerel([ITEM_WITH_EVENT], apiKey ?? undefined, {
    observedAt: AT,
    fetcher,
    sleep,
  });
}

describe("forwardToMackerel", () => {
  it("OTLP の JSON を API キーを付けて Mackerel に送る", async () => {
    const fetcher = fakeFetch(() => new Response("{}"));
    await forward(fetcher, "api-key");
    expect(fetcher).toHaveBeenCalledTimes(1);
    const [url, init] = fetcher.mock.calls[0];
    expect(url).toBe(MACKEREL_OTLP_LOGS_ENDPOINT);
    expect(init?.method).toBe("POST");
    expect(init?.headers).toEqual({
      "Content-Type": "application/json",
      "Mackerel-Api-Key": "api-key",
    });
    expect(init?.signal).toBeInstanceOf(AbortSignal);
    const body = JSON.parse(String(init?.body));
    expect(
      body.resourceLogs[0].scopeLogs[0].logRecords[0].body.stringValue,
    ).toBe('{"event":"admin.audit"}');
    expect(errorSpy).not.toHaveBeenCalled();
    expect(warnSpy).not.toHaveBeenCalled();
  });

  it("送るログがなければ送らない", async () => {
    const fetcher = fakeFetch(() => new Response("{}"));
    await forwardToMackerel([ITEM_WITHOUT_EVENT], "key", {
      observedAt: AT,
      fetcher,
    });
    expect(fetcher).not.toHaveBeenCalled();
    expect(errorSpy).not.toHaveBeenCalled();
  });

  it("API キーが未設定なら送らずに、エラーのログを残す", async () => {
    const fetcher = fakeFetch(() => new Response("{}"));
    await forward(fetcher, null);
    expect(fetcher).not.toHaveBeenCalled();
    expect(errorSpy).toHaveBeenCalledWith(
      expect.stringContaining("MACKEREL_API_KEY"),
    );
  });

  it("送り直しても意味のないエラー（キーの誤りなど）は送り直さず、ステータスと本文をログに残す", async () => {
    const fetcher = fakeFetch(
      () => new Response("invalid api key", { status: 401 }),
    );
    await expect(forward(fetcher)).resolves.toBeUndefined();
    expect(fetcher).toHaveBeenCalledTimes(1);
    expect(sleep).not.toHaveBeenCalled();
    expect(errorSpy).toHaveBeenCalledWith(
      expect.stringContaining("HTTP 401"),
      "invalid api key",
    );
  });

  it("送り直しを求める応答・通信の失敗のときは、待ってから送り直す", async () => {
    const fetcher = fakeFetch(
      () => new Response("busy", { status: 503 }),
      () => Promise.reject(new TypeError("network error")),
      () => new Response("{}"),
    );
    await forward(fetcher);
    expect(fetcher).toHaveBeenCalledTimes(3);
    expect(sleep.mock.calls).toEqual([[500], [1000]]);
    expect(errorSpy).not.toHaveBeenCalled();
  });

  it("上限の回数まで送れなかったら、例外は投げずにログに残す", async () => {
    const error = new TypeError("network error");
    const fetcher = fakeFetch(() => Promise.reject(error));
    await expect(forward(fetcher)).resolves.toBeUndefined();
    expect(fetcher).toHaveBeenCalledTimes(MAX_ATTEMPTS);
    expect(errorSpy).toHaveBeenCalledTimes(1);
    expect(errorSpy).toHaveBeenCalledWith(expect.any(String), error);
  });

  it("上限の回数まで送り直しを求められたら、最後のステータスをログに残す", async () => {
    const fetcher = fakeFetch(() => new Response("slow down", { status: 429 }));
    await forward(fetcher);
    expect(fetcher).toHaveBeenCalledTimes(MAX_ATTEMPTS);
    expect(errorSpy).toHaveBeenCalledWith(
      expect.stringContaining("HTTP 429"),
      "slow down",
    );
  });

  it("一部のログが受け付けられなかったら、送り直さずに件数とメッセージを警告に残す", async () => {
    const fetcher = fakeFetch(
      () =>
        new Response(
          JSON.stringify({
            partialSuccess: {
              rejectedLogRecords: "1",
              errorMessage: "body too large",
            },
          }),
        ),
    );
    await forward(fetcher);
    expect(fetcher).toHaveBeenCalledTimes(1);
    expect(warnSpy).toHaveBeenCalledWith(
      expect.stringContaining("1 件"),
      "body too large",
    );
  });

  it("空の部分的な成功（すべて受け付けた）は警告しない", async () => {
    const fetcher = fakeFetch(
      () => new Response(JSON.stringify({ partialSuccess: {} })),
    );
    await forward(fetcher);
    expect(warnSpy).not.toHaveBeenCalled();
  });
});
