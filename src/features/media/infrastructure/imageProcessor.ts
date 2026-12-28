/**
 * 画像処理の Worker（`canshi-image`、`packages/image`）を、Service Binding で呼ぶ。操作・上限・エラーは
 * `packages/image/README.md` を参照
 */

/** ローカルの開発環境のように、`canshi-image` がないこともある */
export type ImageProcessorEnv = Partial<Pick<Env, "IMAGE_PROCESSOR">>;

export type ImageOperation = "thumbnail" | "square" | "jpeg";

export type ImageToProcess = {
  bytes: Uint8Array<ArrayBuffer>;
  /** EXIF の向き。HEIC では、画像処理の Worker が向きを直すため渡さない */
  orientation?: number;
};

export type ProcessImageResult =
  | { ok: true; bytes: Uint8Array<ArrayBuffer> }
  | {
      ok: false;
      /**
       * - `rejected`：壊れている・大きすぎるなど、その画像は何度送っても処理できない
       * - `unavailable`：混んでいるか、コンテナが動いていない。画像のせいではない
       * - `failed`：処理の途中で失敗した。同じ画像でまた失敗することもある
       */
      reason: "rejected" | "unavailable" | "failed";
      /** ログに残す、失敗の理由 */
      cause: unknown;
    };

/** 画像のせいで処理できないときのステータス */
const REJECTED_STATUSES = [413, 415, 422];

export async function processImage(
  operation: ImageOperation,
  image: ImageToProcess,
  env: ImageProcessorEnv,
  signal: AbortSignal,
): Promise<ProcessImageResult> {
  if (!env.IMAGE_PROCESSOR) {
    return {
      ok: false,
      reason: "unavailable",
      cause: "IMAGE_PROCESSOR のバインディングがありません",
    };
  }
  try {
    const response = await env.IMAGE_PROCESSOR.fetch(
      `https://canshi-image/${operation}?orientation=${image.orientation ?? 1}`,
      { method: "POST", body: image.bytes, signal },
    );
    if (response.ok) {
      return { ok: true, bytes: new Uint8Array(await response.arrayBuffer()) };
    }
    return {
      ok: false,
      reason: REJECTED_STATUSES.includes(response.status)
        ? "rejected"
        : response.status === 503
          ? "unavailable"
          : "failed",
      cause: `${response.status} ${await response.text()}`,
    };
  } catch (error) {
    return { ok: false, reason: "failed", cause: error };
  }
}
