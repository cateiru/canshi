import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ContainerRunner } from "./containerRunner";

const TIMEOUTS = {
  startMs: 2_000,
  requestMs: 5_000,
  drainMs: 1_000,
  inactivityMs: 60_000,
};
const NEW_IMAGE = "registry/image:new";
const OLD_IMAGE = "registry/image:old";

type Handler = (request: Request) => Promise<Response>;

/** Durable Object の `ctx.container` の代わり。起動・停止の順番を `events` に残す */
function createContainer({
  runningImage = null as string | null,
  /** SIGTERM を受けたら終わるか */
  stopsOnSignal = true,
  /** 起動しても、すぐに止まるか */
  crashesOnStart = false,
  process = (async () => new Response("画像")) as Handler,
  healthz = (async () => new Response("ok")) as Handler,
} = {}) {
  const events: string[] = [];
  let image = runningImage;
  let exited = () => {};
  const container = {
    get running() {
      return image !== null;
    },
    start: vi.fn((options?: ContainerStartupOptions) => {
      events.push(`start ${options?.image}`);
      image = crashesOnStart ? null : (options?.image ?? null);
    }),
    inspect: async () => (image === null ? null : { labels: {}, image }),
    monitor: vi.fn(
      () =>
        new Promise<void>((resolve) => {
          exited = resolve;
        }),
    ),
    signal: vi.fn((signo: number) => {
      events.push(`signal ${signo}`);
      if (stopsOnSignal) {
        image = null;
        exited();
      }
    }),
    destroy: vi.fn(async () => {
      events.push("destroy");
      image = null;
      exited();
    }),
    setInactivityTimeout: vi.fn(async () => {}),
    getTcpPort: () =>
      ({
        fetch: async (input: RequestInfo, init?: RequestInit) => {
          // Node.js では、ストリームの本文に duplex が要る
          const request = new Request(input, {
            ...init,
            ...(init?.body ? { duplex: "half" } : {}),
          } as RequestInit);
          return new URL(request.url).pathname === "/healthz"
            ? healthz(request)
            : process(request);
        },
      }) as unknown as Fetcher,
  };
  return { container, events };
}

function run(container: ReturnType<typeof createContainer>["container"]) {
  const runner = new ContainerRunner(container, NEW_IMAGE, TIMEOUTS);
  return runner.process(
    new Request("https://image/thumbnail?orientation=6", {
      method: "POST",
      body: "元の画像",
    }),
  );
}

describe("ContainerRunner", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.spyOn(console, "error").mockImplementation(() => {});
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it("止まっていれば、今のイメージで起動してから渡す", async () => {
    const { container } = createContainer({
      process: async (request) =>
        new Response(`${request.url} ${await request.text()}`, {
          headers: { "X-Image-Width": "512" },
        }),
    });
    const response = await run(container);

    expect(container.start).toHaveBeenCalledExactlyOnceWith({
      image: NEW_IMAGE,
      instance: "basic",
      enableInternet: false,
    });
    expect(container.setInactivityTimeout).toHaveBeenCalledWith(60_000);
    expect(response.headers.get("X-Image-Width")).toBe("512");
    // コンテナには https でつなげないため、元の URL のまま渡さない
    await expect(response.text()).resolves.toBe(
      "http://container/thumbnail?orientation=6 元の画像",
    );
  });

  it("起動の確認の応答を、画像を渡す前に読み切る", async () => {
    const health = new Response("ok");
    let consumed = false;
    const { container } = createContainer({
      healthz: async () => health,
      process: async () => {
        consumed = health.bodyUsed;
        return new Response("画像");
      },
    });
    await run(container);
    expect(consumed).toBe(true);
  });

  // 待ったままの monitor() があると、Durable Object が休めず、コンテナも止まらない
  it("画像を渡すだけなら、monitor() を呼ばない", async () => {
    const { container } = createContainer();
    await run(container);
    expect(container.monitor).not.toHaveBeenCalled();
  });

  it("同じイメージで動いていれば、起動し直さない", async () => {
    const { container, events } = createContainer({ runningImage: NEW_IMAGE });
    await run(container);
    expect(events).toEqual([]);
  });

  it("起動の途中（イメージが空）なら、入れ替えずに待つ", async () => {
    const { container, events } = createContainer({ runningImage: "" });
    await run(container);
    expect(events).toEqual([]);
  });

  it("古いイメージで動いていれば、終わらせてから新しいイメージで起動する", async () => {
    const { container, events } = createContainer({ runningImage: OLD_IMAGE });
    const response = await run(container);
    expect(response.status).toBe(200);
    expect(events).toEqual(["signal 15", `start ${NEW_IMAGE}`]);
  });

  it("古いコンテナが時間内に終わらなければ、止めてから起動する", async () => {
    const { container, events } = createContainer({
      runningImage: OLD_IMAGE,
      stopsOnSignal: false,
    });
    const response = run(container);
    await vi.advanceTimersByTimeAsync(TIMEOUTS.drainMs);
    await expect(response).resolves.toMatchObject({ status: 200 });
    expect(events).toEqual(["signal 15", "destroy", `start ${NEW_IMAGE}`]);
  });

  it("受け取れるようになるまで待つ", async () => {
    let tries = 0;
    const { container } = createContainer({
      healthz: async () => {
        tries++;
        if (tries < 3) {
          throw new Error("まだ待ち受けていない");
        }
        return new Response(null, { status: 204 });
      },
    });
    const response = run(container);
    await vi.advanceTimersByTimeAsync(300);
    await expect(response).resolves.toMatchObject({ status: 200 });
    expect(tries).toBe(3);
  });

  it("時間内に起動しなければ、止めて 503 にする", async () => {
    const { container, events } = createContainer({
      healthz: async () => {
        throw new Error("待ち受けていない");
      },
    });
    const failed = expect(run(container)).rejects.toMatchObject({
      status: 503,
      code: "container_unavailable",
    });
    await vi.advanceTimersByTimeAsync(TIMEOUTS.startMs + 100);
    await failed;
    expect(events).toEqual([`start ${NEW_IMAGE}`, "destroy"]);
  });

  it("起動してすぐに止まったら、待たずに 503 にする", async () => {
    const { container } = createContainer({ crashesOnStart: true });
    await expect(run(container)).rejects.toMatchObject({ status: 503 });
  });

  it("処理の途中で落ちたら 502 にする", async () => {
    const { container } = createContainer({
      process: async () => {
        throw new Error("Network connection lost.");
      },
    });
    await expect(run(container)).rejects.toMatchObject({
      status: 502,
      code: "container_failed",
    });
  });

  it("コンテナが返したエラーは、そのまま返す", async () => {
    const { container } = createContainer({
      process: async () =>
        Response.json({ error: { code: "invalid_image" } }, { status: 422 }),
    });
    await expect(run(container)).resolves.toMatchObject({ status: 422 });
  });

  it("処理が終わらなければ、コンテナを止めて 504 にする", async () => {
    // AbortSignal.timeout は偽の時計で進まないため、期限を短くして実際に待つ
    vi.useRealTimers();
    const { container, events } = createContainer({
      runningImage: NEW_IMAGE,
      process: (request) =>
        new Promise((_, reject) => {
          request.signal.addEventListener("abort", () =>
            reject(request.signal.reason),
          );
        }),
    });
    const runner = new ContainerRunner(container, NEW_IMAGE, {
      ...TIMEOUTS,
      requestMs: 20,
    });
    await expect(
      runner.process(new Request("https://image/thumbnail")),
    ).rejects.toMatchObject({ status: 504, code: "timeout" });
    expect(events).toEqual(["destroy"]);
  });
});
