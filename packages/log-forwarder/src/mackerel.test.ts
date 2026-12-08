import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { forwardToMackerel, MACKEREL_OTLP_LOGS_ENDPOINT } from "./mackerel";

const AT = Date.UTC(2026, 11, 8, 3, 0, 0);

const ITEM_WITH_LOG = {
  event: null,
  eventTimestamp: AT,
  logs: [{ level: "info", message: ["hello"], timestamp: AT }],
  exceptions: [],
  diagnosticsChannelEvents: [],
  scriptName: "canshi-admin",
  outcome: "ok",
  executionModel: "stateless",
  truncated: false,
  cpuTime: 1,
  wallTime: 1,
} satisfies TraceItem;

const ITEM_WITHOUT_LOG = { ...ITEM_WITH_LOG, logs: [] } satisfies TraceItem;

let errorSpy: ReturnType<typeof vi.spyOn>;
let warnSpy: ReturnType<typeof vi.spyOn>;

beforeEach(() => {
  errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
  warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});
});

afterEach(() => {
  vi.restoreAllMocks();
});

function fakeFetch(response: () => Response | Promise<Response>) {
  return vi.fn<typeof fetch>(async () => response());
}

describe("forwardToMackerel", () => {
  it("OTLP の JSON を API キーを付けて Mackerel に送る", async () => {
    const fetcher = fakeFetch(() => new Response("{}"));
    await forwardToMackerel([ITEM_WITH_LOG], "api-key", {
      observedAt: AT,
      fetcher,
    });
    expect(fetcher).toHaveBeenCalledTimes(1);
    const [url, init] = fetcher.mock.calls[0];
    expect(url).toBe(MACKEREL_OTLP_LOGS_ENDPOINT);
    expect(init?.method).toBe("POST");
    expect(init?.headers).toEqual({
      "Content-Type": "application/json",
      "Mackerel-Api-Key": "api-key",
    });
    const body = JSON.parse(String(init?.body));
    expect(
      body.resourceLogs[0].scopeLogs[0].logRecords[0].body.stringValue,
    ).toBe("hello");
    expect(errorSpy).not.toHaveBeenCalled();
    expect(warnSpy).not.toHaveBeenCalled();
  });

  it("送るログがなければ送らない", async () => {
    const fetcher = fakeFetch(() => new Response("{}"));
    await forwardToMackerel([ITEM_WITHOUT_LOG], "api-key", {
      observedAt: AT,
      fetcher,
    });
    expect(fetcher).not.toHaveBeenCalled();
    expect(errorSpy).not.toHaveBeenCalled();
  });

  it("API キーが未設定なら送らずに、エラーのログを残す", async () => {
    const fetcher = fakeFetch(() => new Response("{}"));
    await forwardToMackerel([ITEM_WITH_LOG], undefined, {
      observedAt: AT,
      fetcher,
    });
    expect(fetcher).not.toHaveBeenCalled();
    expect(errorSpy).toHaveBeenCalledWith(
      expect.stringContaining("MACKEREL_API_KEY"),
    );
  });

  it("Mackerel がエラーを返したら、例外は投げずにステータスと本文をログに残す", async () => {
    const fetcher = fakeFetch(
      () => new Response("invalid api key", { status: 401 }),
    );
    await expect(
      forwardToMackerel([ITEM_WITH_LOG], "api-key", {
        observedAt: AT,
        fetcher,
      }),
    ).resolves.toBeUndefined();
    expect(errorSpy).toHaveBeenCalledWith(
      expect.stringContaining("HTTP 401"),
      "invalid api key",
    );
  });

  it("通信に失敗しても例外は投げずにログに残す", async () => {
    const error = new TypeError("network error");
    const fetcher = fakeFetch(() => Promise.reject(error));
    await expect(
      forwardToMackerel([ITEM_WITH_LOG], "api-key", {
        observedAt: AT,
        fetcher,
      }),
    ).resolves.toBeUndefined();
    expect(errorSpy).toHaveBeenCalledWith(expect.any(String), error);
  });

  it("一部のログが受け付けられなかったら、件数とメッセージを警告に残す", async () => {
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
    await forwardToMackerel([ITEM_WITH_LOG], "api-key", {
      observedAt: AT,
      fetcher,
    });
    expect(warnSpy).toHaveBeenCalledWith(
      expect.stringContaining("1 件"),
      "body too large",
    );
  });

  it("空の部分的な成功（すべて受け付けた）は警告しない", async () => {
    const fetcher = fakeFetch(
      () => new Response(JSON.stringify({ partialSuccess: {} })),
    );
    await forwardToMackerel([ITEM_WITH_LOG], "api-key", {
      observedAt: AT,
      fetcher,
    });
    expect(warnSpy).not.toHaveBeenCalled();
  });
});
