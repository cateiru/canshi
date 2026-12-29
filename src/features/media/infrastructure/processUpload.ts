import { MediaUploadError } from "@/domain/media/uploadError";
import { logError } from "@/features/shared/logError";
import {
  type ImageOperation,
  type ImageProcessorEnv,
  type ImageToProcess,
  processImage,
} from "./imageProcessor";

/**
 * 処理を待つ時間。コンテナの起動から始まっても、ふつうの写真は終わる長さにする。呼び出し側（AI など）が先に諦めて、
 * 結果を受け取れなくなるのを避けるため、画像処理の Worker の期限の合計より短くする
 */
const PROCESS_TIMEOUT_MS = 45_000;

/**
 * アップロードされた画像を、保存する前に画像処理の Worker で加工する。読み込めないときと、画像処理の Worker が
 * 使えないときは `MediaUploadError` を投げる
 */
export async function processUploadedImage(
  operation: Exclude<ImageOperation, "thumbnail">,
  image: ImageToProcess,
  env: ImageProcessorEnv,
): Promise<Uint8Array<ArrayBuffer>> {
  const result = await processImage(
    operation,
    image,
    env,
    AbortSignal.timeout(PROCESS_TIMEOUT_MS),
  );
  if (result.ok) {
    return result.bytes;
  }
  if (result.reason === "rejected") {
    throw new MediaUploadError("画像を読み込めませんでした");
  }
  logError("アップロードされた画像を加工できませんでした", undefined, {
    operation,
    cause: String(result.cause),
  });
  throw new MediaUploadError(
    "画像の処理が混み合っているか、一時的に使えません。時間をおいてもう一度お試しください",
    503,
  );
}
