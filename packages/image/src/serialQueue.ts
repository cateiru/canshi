import { ImageError } from "./errors";

/**
 * 1 つずつ順に実行する。大きい画像は 1 枚でコンテナのメモリをほとんど使うため、コンテナには 1 枚ずつ渡す。
 *
 * 待てる数と時間に上限を設ける。呼び出し側は後でやり直せるので、長く待たせるより早く断る。
 */
export class SerialQueue {
  #running = false;
  readonly #waiting: (() => void)[] = [];

  constructor(
    private readonly limits: { maxWaiting: number; maxWaitMs: number },
  ) {}

  async run<T>(task: () => Promise<T>): Promise<T> {
    await this.#acquire();
    try {
      return await task();
    } finally {
      this.#release();
    }
  }

  async #acquire(): Promise<void> {
    if (!this.#running) {
      this.#running = true;
      return;
    }
    if (this.#waiting.length >= this.limits.maxWaiting) {
      throw new ImageError(503, "busy");
    }
    await new Promise<void>((resolve, reject) => {
      const start = () => {
        clearTimeout(timer);
        resolve();
      };
      const timer = setTimeout(() => {
        this.#waiting.splice(this.#waiting.indexOf(start), 1);
        reject(new ImageError(503, "busy"));
      }, this.limits.maxWaitMs);
      this.#waiting.push(start);
    });
  }

  /** 待っているものがあれば、実行中のまま次に渡す */
  #release(): void {
    const next = this.#waiting.shift();
    if (next) {
      next();
    } else {
      this.#running = false;
    }
  }
}
