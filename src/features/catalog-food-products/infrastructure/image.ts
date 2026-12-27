import { sanitizeImage } from "@/features/media/domain/exif";
import { parseImageDimensions } from "@/features/media/domain/imageDimensions";
import {
  formatBytes,
  resolveMediaLimits,
} from "@/features/media/domain/limits";
import {
  SNIFF_HEAD_BYTES,
  sniffMediaType,
} from "@/features/media/domain/mimeSniff";
import {
  type ImageProcessorEnv,
  processImage,
} from "@/features/media/infrastructure/imageProcessor";
import { MediaUploadError } from "@/features/media/infrastructure/storage";
import { logError } from "@/features/shared/logError";
import type { CatalogFoodProductImageFile } from "../domain/catalogFoodProductRepository";

/**
 * AI との接続（MCP）・API から登録する、共通のごはん商品の画像の加工。管理画面はブラウザで正方形に
 * 切り抜いてから送るが、ここには大きさ・縦横比の決まっていない画像が届くため、画像処理の Worker（`packages/image` の
 * `/square`）で、管理画面と同じ形（一辺 `CATALOG_IMAGE_MAX_EDGE` px 以下の正方形で、メタデータを持たない JPEG）にする。
 * 切り抜く位置は、管理画面の切り抜きの初期位置と同じく画像の中央にする
 */

/**
 * 一辺の上限（px）。管理画面の `IMAGE_MAX_EDGE`（`packages/admin/src/catalog/image.ts`）・画像処理の Worker の
 * `squareMaxEdge`（`packages/image/container/server.go`）と同じ値
 */
export const CATALOG_IMAGE_MAX_EDGE = 800;

/** 受け付ける画素数の上限。画像処理の Worker の `maxPixels`（`packages/image/container/decode.go`）と同じ値 */
export const CATALOG_IMAGE_MAX_PIXELS = 50_000_000;

/**
 * 処理を待つ時間。コンテナの起動から始まっても、ふつうの写真は終わる長さにする。呼び出し側（AI など）が先に諦めて、
 * 結果を受け取れなくなるのを避けるため、画像処理の Worker の期限の合計より短くする
 */
const PROCESS_TIMEOUT_MS = 45_000;

/** 切り抜いた画像（`CatalogFoodProductImageFile`） */
export type CatalogImage = CatalogFoodProductImageFile;

/**
 * 画像の中央を正方形に切り抜き、一辺 `CATALOG_IMAGE_MAX_EDGE` px 以下の JPEG にする（小さい画像は
 * 拡大しない）。EXIF の Orientation は画素に適用し、透明な部分は白で塗る。
 * 画像でない・読み込めない・大きすぎるときと、画像処理の Worker が使えないときは `MediaUploadError` を投げる
 */
export async function toCatalogImage(
  input: Uint8Array,
  env: ImageProcessorEnv,
): Promise<CatalogImage> {
  const sniffed = sniffMediaType(input.subarray(0, SNIFF_HEAD_BYTES));
  if (sniffed?.kind !== "image") {
    throw new MediaUploadError(
      "対応していない形式です（画像は JPEG／PNG／WebP／GIF）",
      415,
    );
  }
  const { maxImageBytes } = resolveMediaLimits();
  if (input.byteLength > maxImageBytes) {
    throw new MediaUploadError(
      `画像は ${formatBytes(maxImageBytes)} 以下にしてください`,
      413,
    );
  }
  const { bytes, orientation } = sanitizeImage(input, sniffed.mimeType);
  const dimensions = parseImageDimensions(bytes, sniffed.mimeType);
  if (!dimensions) {
    throw new MediaUploadError("画像を読み込めませんでした");
  }
  if (dimensions.width * dimensions.height > CATALOG_IMAGE_MAX_PIXELS) {
    throw new MediaUploadError(
      `画像が大きすぎます。画素数を ${CATALOG_IMAGE_MAX_PIXELS / 1_000_000} 百万画素以下にしてください`,
    );
  }

  const result = await processImage(
    "square",
    { bytes: new Uint8Array(bytes), orientation },
    env,
    AbortSignal.timeout(PROCESS_TIMEOUT_MS),
  );
  if (!result.ok) {
    if (result.reason === "rejected") {
      throw new MediaUploadError("画像を読み込めませんでした");
    }
    logError("共通のごはん商品の画像を加工できませんでした", undefined, {
      cause: String(result.cause),
    });
    throw new MediaUploadError(
      "画像の処理が混み合っているか、一時的に使えません。時間をおいてもう一度お試しください",
      503,
    );
  }
  const size = parseImageDimensions(result.bytes, "image/jpeg")?.width;
  if (!size) {
    throw new Error("画像処理の Worker が JPEG でないものを返しました");
  }
  return { bytes: result.bytes, size };
}
