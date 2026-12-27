import { sanitizeImage } from "@/features/media/domain/exif";
import { parseImageDimensions } from "@/features/media/domain/imageDimensions";
import {
  formatBytes,
  resolveMediaLimits,
} from "@/features/media/domain/limits";
import {
  HEIC_MIME_TYPE,
  SNIFF_HEAD_BYTES,
  type SupportedImageMimeType,
  sniffMediaType,
} from "@/features/media/domain/mimeSniff";
import { MediaUploadError } from "@/features/media/domain/uploadError";
import type {
  ImageProcessorEnv,
  ImageToProcess,
} from "@/features/media/infrastructure/imageProcessor";
import { processUploadedImage } from "@/features/media/infrastructure/processUpload";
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
      "対応していない形式です（画像は JPEG／PNG／WebP／GIF／HEIC）",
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
  const bytes = await processUploadedImage(
    "square",
    // HEIC の画素数は、画像処理の Worker が確かめる
    sniffed.mimeType === HEIC_MIME_TYPE
      ? { bytes: new Uint8Array(input) }
      : sanitize(input, sniffed.mimeType),
    env,
  );
  const size = parseImageDimensions(bytes, "image/jpeg")?.width;
  if (!size) {
    throw new Error("画像処理の Worker が JPEG でないものを返しました");
  }
  return { bytes, size };
}

/** 渡す前に、画素数の上限を確かめ、EXIF から向きを読む */
function sanitize(
  input: Uint8Array,
  mimeType: SupportedImageMimeType,
): ImageToProcess {
  const { bytes, orientation } = sanitizeImage(input, mimeType);
  const dimensions = parseImageDimensions(bytes, mimeType);
  if (!dimensions) {
    throw new MediaUploadError("画像を読み込めませんでした");
  }
  if (dimensions.width * dimensions.height > CATALOG_IMAGE_MAX_PIXELS) {
    throw new MediaUploadError(
      `画像が大きすぎます。画素数を ${CATALOG_IMAGE_MAX_PIXELS / 1_000_000} 百万画素以下にしてください`,
    );
  }
  return { bytes: new Uint8Array(bytes), orientation };
}
