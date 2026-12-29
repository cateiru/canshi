import type { MediaAsset } from "@/db/schema";
import { sanitizeImage } from "@/domain/media/exif";
import {
  HEIC_MIME_TYPE,
  mediaKindOf,
  SNIFF_HEAD_BYTES,
  sniffMediaType,
  THUMBNAIL_MIME_TYPE,
} from "@/domain/media/mimeSniff";
import {
  thumbnailObjectKeyOf,
  videoFrameObjectKeyOf,
} from "@/domain/media/objectKey";
import { THUMBNAIL_RETRY_DELAY_MS } from "@/domain/media/thumbnailQueue";
import { logError, logWarning } from "@/features/shared/logError";
import {
  type ImageProcessorEnv,
  processImage,
} from "@/infrastructure/media/imageProcessor";
import { createMediaAssetRepository } from "@/infrastructure/media/mediaAssetRepository";
import { listMediaAssetsWaitingForThumbnail } from "@/infrastructure/media/queries";
import {
  deleteMediaObjects,
  type MediaEnv,
  readMediaObject,
} from "@/infrastructure/media/storage";

/*
 * サムネイルは、アップロードの応答を返した後に作る。コンテナの起動と処理に数秒かかるため、応答を待たせない。
 * 作れなくても写真は保存できていて、それまでは元の画像を表示する（`src/infrastructure/media/serve.ts` の `serveThumbnail`）。
 * 作れなかったものは、定期実行（`src/worker.ts`）が作り直す
 */

export type ThumbnailEnv = MediaEnv & ImageProcessorEnv;

/** 応答を返した後に使える時間（`waitUntil` の 30 秒）に収める */
const AFTER_RESPONSE_MS = 25_000;

/** 1 回の定期実行で使う時間。次の定期実行（15 分後）と重ねない */
const SCHEDULED_MS = 10 * 60_000;
const SCHEDULED_LIMIT = 100;
/** 画像処理の Worker が、待たせる時間・起動・処理に使う時間の合計より長くする（`packages/image/src/imageContainer.ts`） */
const SCHEDULED_EACH_MS = 70_000;

/**
 * 保存したばかりのメディアのサムネイルを作る。応答を返した後（`after`・`waitUntil`）に呼ぶ。
 * 失敗しても例外にしない
 */
export async function createThumbnails(
  assets: readonly MediaAsset[],
  env: ThumbnailEnv,
): Promise<void> {
  await createEach(assets, env, {
    totalMs: AFTER_RESPONSE_MS,
    eachMs: AFTER_RESPONSE_MS,
  });
}

/** サムネイルを作れていないメディアを探して作る。定期実行から呼ぶ */
export async function createWaitingThumbnails(
  env: ThumbnailEnv,
  now: Date = new Date(),
): Promise<void> {
  const assets = await listMediaAssetsWaitingForThumbnail(
    {
      createdBefore: new Date(now.getTime() - THUMBNAIL_RETRY_DELAY_MS),
      limit: SCHEDULED_LIMIT,
    },
    env.DB,
  );
  await createEach(assets, env, {
    totalMs: SCHEDULED_MS,
    eachMs: SCHEDULED_EACH_MS,
  });
}

/** 1 つずつ作る。時間を使い切るか、画像処理の Worker が使えないとわかったら、残りは次の定期実行に回す */
async function createEach(
  assets: readonly MediaAsset[],
  env: ThumbnailEnv,
  { totalMs, eachMs }: { totalMs: number; eachMs: number },
): Promise<void> {
  const deadline = Date.now() + totalMs;
  for (const asset of assets) {
    const remainingMs = deadline - Date.now();
    if (remainingMs <= 0) {
      return;
    }
    try {
      const signal = AbortSignal.timeout(Math.min(eachMs, remainingMs));
      if (!(await createThumbnail(asset, env, signal))) {
        return;
      }
    } catch (error) {
      // D1・R2 の一時的な失敗。回数は足さず、次の定期実行で作り直す
      logError("サムネイルの作成に失敗しました", error, { assetId: asset.id });
    }
  }
}

/** 画像処理の Worker が使えなければ false */
async function createThumbnail(
  asset: MediaAsset,
  env: ThumbnailEnv,
  signal: AbortSignal,
): Promise<boolean> {
  const repository = createMediaAssetRepository(env.DB);
  const isVideo = mediaKindOf(asset.mimeType) === "video";
  const sourceKey = isVideo
    ? videoFrameObjectKeyOf(asset.objectKey)
    : asset.objectKey;
  const source = await readMediaObject(sourceKey, env);
  if (!source) {
    // 作る前に削除されたか、同時に作っていたほかの処理が先に終えた。行が残っていて作れないなら、回数の上限で諦める
    await repository.failThumbnail(asset.id, { giveUp: false });
    return true;
  }

  const bytes = new Uint8Array(await source.arrayBuffer());
  const result = await processImage(
    "thumbnail",
    { bytes, orientation: readOrientation(bytes) },
    env,
    signal,
  );
  if (!result.ok) {
    const detail = { assetId: asset.id, cause: String(result.cause) };
    if (result.reason === "unavailable") {
      logWarning("画像処理の Worker が使えないため、後で作ります", detail);
      return false;
    }
    if (result.reason === "rejected") {
      logWarning("サムネイルを作れない画像でした", detail);
    } else {
      logError("サムネイルの作成に失敗しました", undefined, detail);
    }
    await repository.failThumbnail(asset.id, {
      giveUp: result.reason === "rejected",
    });
    return true;
  }

  const thumbnailKey = thumbnailObjectKeyOf(asset.objectKey);
  await env.MEDIA_BUCKET.put(thumbnailKey, result.bytes, {
    httpMetadata: { contentType: THUMBNAIL_MIME_TYPE },
  });
  const completed = await repository.completeThumbnail(asset.id, {
    objectKey: thumbnailKey,
    sizeBytes: result.bytes.byteLength,
  });
  if (!completed) {
    // 作っている間にメディアが削除された。どこからも参照されないファイルを残さない
    await deleteMediaObjects([thumbnailKey], env);
  } else if (isVideo) {
    await deleteMediaObjects([sourceKey], env);
  }
  return true;
}

/** 保存した画像には、EXIF の向きだけが残っている（`src/domain/media/exif.ts`） */
function readOrientation(bytes: Uint8Array): number {
  const sniffed = sniffMediaType(bytes.slice(0, SNIFF_HEAD_BYTES));
  return sniffed?.kind === "image" && sniffed.mimeType !== HEIC_MIME_TYPE
    ? sanitizeImage(bytes, sniffed.mimeType).orientation
    : 1;
}
