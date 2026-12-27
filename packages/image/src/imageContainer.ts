import { DurableObject } from "cloudflare:workers";
import { ContainerRunner } from "./containerRunner";
import { ImageError } from "./errors";
import { SerialQueue } from "./serialQueue";

/** wrangler.jsonc の `images` の名前 */
const IMAGE_NAME = "processor";

const MAX_WAITING = 8;
const MAX_WAIT_MS = 15_000;

/**
 * 画像処理のコンテナを 1 つ持つ Durable Object。いつも同じ名前で呼び（`index.ts`）、コンテナを 1 つだけにする。
 */
export class ImageContainer extends DurableObject<Env> {
  readonly #queue = new SerialQueue({
    maxWaiting: MAX_WAITING,
    maxWaitMs: MAX_WAIT_MS,
  });
  readonly #runner: ContainerRunner;

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    const image = ctx.container?.images[IMAGE_NAME];
    if (!ctx.container || !image) {
      throw new Error("コンテナの設定がありません");
    }
    this.#runner = new ContainerRunner(ctx.container, image, {
      startMs: 15_000,
      requestMs: 35_000,
      drainMs: 10_000,
      // 続けて写真を選ぶときに、毎回の起動を待たずに済む長さ。長いほど、使っていない時間の費用がかかる
      inactivityMs: 2 * 60_000,
    });
  }

  override async fetch(request: Request): Promise<Response> {
    try {
      return await this.#queue.run(() => this.#runner.process(request));
    } catch (error) {
      if (!(error instanceof ImageError)) {
        throw error;
      }
      if (error.code === "busy") {
        console.warn("画像の処理が混んでいるため断りました");
      } else {
        console.error("コンテナで画像を処理できませんでした", {
          code: error.code,
          cause: String(error.cause),
        });
      }
      return error.toResponse();
    }
  }
}
