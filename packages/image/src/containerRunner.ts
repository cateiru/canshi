import { ImageError } from "./errors";
import { logError } from "./logError";

const PORT = 8080;
/** つなぐ先は getTcpPort で決まるため、ホスト名は何でもよい */
const CONTAINER_ORIGIN = "http://container";
const SIGTERM = 15;
const READY_POLL_MS = 100;
const READY_FETCH_TIMEOUT_MS = 1_000;

export type ContainerTimeouts = {
  /** 起動して、画像を受け取れるようになるまで待つ時間 */
  startMs: number;
  /** 1 枚の処理を待つ時間。Go のサーバーの期限（`container/server.go` の processTimeout）より長くする */
  requestMs: number;
  /** 古いイメージのコンテナが終わるのを待つ時間 */
  drainMs: number;
  /** 最後の画像から、コンテナを止めるまでの時間 */
  inactivityMs: number;
};

type ContainerApi = Pick<
  Container,
  | "running"
  | "start"
  | "inspect"
  | "monitor"
  | "signal"
  | "destroy"
  | "getTcpPort"
  | "setInactivityTimeout"
>;

/**
 * コンテナの起動・停止・イメージの入れ替えと、画像の受け渡しを行う。
 *
 * 同時に 1 つの処理だけが使う前提（`SerialQueue`）。入れ替えるときに、処理中の画像はない。
 */
export class ContainerRunner {
  constructor(
    private readonly container: ContainerApi,
    /** 今のデプロイのイメージ（`ctx.container.images` の値） */
    private readonly image: string,
    private readonly timeouts: ContainerTimeouts,
  ) {}

  /** 画像を渡し、応答を最後まで読んでから返す（読み終わる前に、次の画像を渡さないため） */
  async process(request: Request): Promise<Response> {
    await this.#ensureReady();

    const { pathname, search } = new URL(request.url);
    const signal = AbortSignal.timeout(this.timeouts.requestMs);
    try {
      // 元のリクエストをそのまま渡さない。コンテナには http の URL でしかつなげず、呼び出し側のヘッダーも要らない
      const response = await this.container
        .getTcpPort(PORT)
        .fetch(`${CONTAINER_ORIGIN}${pathname}${search}`, {
          method: "POST",
          body: request.body,
          signal,
        });
      const body = await response.arrayBuffer();
      return new Response(body, {
        status: response.status,
        headers: response.headers,
      });
    } catch (error) {
      if (!signal.aborted) {
        // メモリが足りなくなって落ちたときなど。次の画像で起動し直す
        throw new ImageError(502, "container_failed", { cause: error });
      }
      // 終わらない処理を残すと、次の画像も断られ続けるため、コンテナごと止める
      await this.#destroy();
      throw new ImageError(504, "timeout", { cause: error });
    }
  }

  /**
   * 今のイメージのコンテナが、画像を受け取れる状態にする。
   *
   * デプロイしても、動いているコンテナは古いイメージのまま残る。そのため、画像を渡す前に毎回イメージを比べる。
   */
  async #ensureReady(): Promise<void> {
    try {
      const info = await this.container.inspect();
      // 起動している途中は、イメージが空の文字列になる
      if (info && info.image !== "" && info.image !== this.image) {
        await this.#stopGracefully();
      }
      if (!this.container.running) {
        this.container.start({
          image: this.image,
          // 1GiB。変えるときは、受け付ける画素数の上限（container/decode.go）も見直す
          instance: "basic",
          enableInternet: false,
        });
      }
      await this.container.setInactivityTimeout(this.timeouts.inactivityMs);
      await this.#waitUntilReady();
    } catch (error) {
      await this.#destroy();
      throw new ImageError(503, "container_unavailable", { cause: error });
    }
  }

  async #waitUntilReady(): Promise<void> {
    const deadline = Date.now() + this.timeouts.startMs;
    let lastError: unknown;
    while (Date.now() < deadline) {
      // 起動の失敗は monitor() でもわかるが、待ったままの monitor() があると Durable Object が最長 15 分休めず、
      // その間コンテナも止まらない（使っていない時間の費用がかかる）ため、running で見分ける
      if (!this.container.running) {
        throw new Error("コンテナが起動の途中で止まりました", {
          cause: lastError,
        });
      }
      try {
        const response = await this.container
          .getTcpPort(PORT)
          .fetch(`${CONTAINER_ORIGIN}/healthz`, {
            signal: AbortSignal.timeout(READY_FETCH_TIMEOUT_MS),
          });
        // 読み残すと、使い回す接続で次のリクエストが切れる
        await response.arrayBuffer();
        if (response.ok) {
          return;
        }
        lastError = new Error(`healthz が ${response.status} を返しました`);
      } catch (error) {
        lastError = error;
      }
      await sleep(READY_POLL_MS);
    }
    throw new Error("コンテナが時間内に起動しませんでした", {
      cause: lastError,
    });
  }

  /** 終わるように頼み、時間内に終わらなければ止める */
  async #stopGracefully(): Promise<void> {
    let timer: ReturnType<typeof setTimeout> | undefined;
    // 終わり方（終了コード）によっては失敗になるが、止まればよい
    const stopped = this.container.monitor().catch(() => {});
    this.container.signal(SIGTERM);
    await Promise.race([
      stopped,
      new Promise<void>((resolve) => {
        timer = setTimeout(resolve, this.timeouts.drainMs);
      }),
    ]);
    clearTimeout(timer);
    await this.#destroy();
  }

  /** 止まっていれば何もしない。止められなくても、元のエラーを隠さないよう例外にしない */
  async #destroy(): Promise<void> {
    if (!this.container.running) {
      return;
    }
    try {
      await this.container.destroy();
    } catch (error) {
      logError("コンテナを止められませんでした", { cause: error });
    }
  }
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
