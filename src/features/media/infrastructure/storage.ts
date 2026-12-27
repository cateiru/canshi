import { getCloudflareContext } from "@opennextjs/cloudflare";
import { and, eq, inArray, lt } from "drizzle-orm";
import { chunk, chunkForBoundParameters } from "@/db/batch";
import { getDb } from "@/db/client";
import { insertWhere } from "@/db/conditionalInsert";
import { type MediaAsset, mediaAssets } from "@/db/schema";
import { detachProfileImages } from "@/features/cats/infrastructure/profileImage";
import { detachUserIcons } from "@/features/users/infrastructure/iconImage";
import { sanitizeImage } from "../domain/exif";
import {
  orientedDimensions,
  parseImageDimensions,
} from "../domain/imageDimensions";
import {
  formatBytes,
  hasStorageCapacity,
  isWithinFileLimit,
  type MediaLimits,
  maxBytesForKind,
  resolveMediaLimits,
} from "../domain/limits";
import {
  HEIC_MIME_TYPE,
  SNIFF_HEAD_BYTES,
  type SniffedImageMimeType,
  type SniffedMediaType,
  type SupportedImageMimeType,
  type SupportedMimeType,
  type SupportedVideoMimeType,
  sniffMediaType,
} from "../domain/mimeSniff";
import {
  buildObjectKey,
  buildPendingObjectKey,
  mediaObjectKeysOf,
  videoFrameObjectKeyOf,
} from "../domain/objectKey";
import { PENDING_MEDIA_RECORD_TYPE } from "../domain/recordTypes";
import { MediaUploadError } from "../domain/uploadError";
import type { ImageProcessorEnv } from "./imageProcessor";
import { processUploadedImage } from "./processUpload";
import {
  listMediaAssetsByRecords,
  nextMediaSortOrder,
  sumMediaStorageBytes,
} from "./queries";
import { liveMediaRecordCondition } from "./recordOwner";

/**
 * R2 と `media_assets` を扱う共通処理。
 * アップロード API・各記録の削除アクションはこのモジュールを通して R2 を操作する
 */

/** R2 の 1 回の delete で渡せるキー数の上限 */
const R2_MAX_DELETE_KEYS = 1000;

type StoreMediaFileInput = {
  /** アップロードされたファイル本体 */
  file: Blob;
  /**
   * 動画から切り出した 1 場面の画像。サーバーでは動画を読めないため、動画では必須。
   * 画像では使わない（サムネイルは元の画像から作る）
   */
  thumbnail?: Blob | null;
};

export type StoreMediaAssetInput = StoreMediaFileInput & {
  recordType: string;
  recordId: string;
  catId: string | null;
};

/**
 * R2 と D1 と画像処理の Worker のバインディング。省略すると `getCloudflareContext()` から取る。
 * Next.js（OpenNext）の外で動く AI との接続（MCP）からは、`getCloudflareContext()` を
 * 使えないため明示的に渡す
 */
export type MediaEnv = Pick<Env, "DB" | "MEDIA_BUCKET"> & ImageProcessorEnv;

function getBucket(env?: MediaEnv): R2Bucket {
  return (env ?? getCloudflareContext().env).MEDIA_BUCKET;
}

async function readHead(blob: Blob): Promise<Uint8Array> {
  return new Uint8Array(await blob.slice(0, SNIFF_HEAD_BYTES).arrayBuffer());
}

async function sniffBlob(blob: Blob): Promise<SniffedMediaType | null> {
  return sniffMediaType(await readHead(blob));
}

type PreparedOriginal = {
  body: Uint8Array | Blob;
  /** 保存する形式。HEIC の写真では、変換した後の形式になる */
  mimeType: SupportedMimeType;
  sizeBytes: number;
  /** 動画の 1 場面。サムネイルの元にする */
  frame: { bytes: Uint8Array; mimeType: string } | null;
  width: number;
  height: number;
};

/**
 * 画像のメタデータを除き、寸法を読む。画像全体はデコードしない（Workers のメモリに収まらないため）。
 * HEIC は、どのブラウザでも表示できるよう、画像処理の Worker で JPEG に変換する
 */
async function readImage(
  file: Blob,
  sniffedMimeType: SniffedImageMimeType,
  env?: MediaEnv,
) {
  let source = new Uint8Array(await file.arrayBuffer());
  let mimeType: SupportedImageMimeType;
  if (sniffedMimeType === HEIC_MIME_TYPE) {
    source = await processUploadedImage(
      "jpeg",
      { bytes: source },
      env ?? getCloudflareContext().env,
    );
    mimeType = "image/jpeg";
  } else {
    mimeType = sniffedMimeType;
  }
  const { bytes, orientation } = sanitizeImage(source, mimeType);
  const dimensions = parseImageDimensions(bytes, mimeType);
  if (!dimensions) {
    throw new MediaUploadError("画像を読み込めませんでした");
  }
  // Orientation による 90 度の回転を反映する
  return { bytes, mimeType, ...orientedDimensions(dimensions, orientation) };
}

async function prepareImage(
  file: Blob,
  sniffedMimeType: SniffedImageMimeType,
  env?: MediaEnv,
): Promise<PreparedOriginal> {
  const { bytes, mimeType, width, height } = await readImage(
    file,
    sniffedMimeType,
    env,
  );
  return {
    body: bytes,
    mimeType,
    sizeBytes: bytes.byteLength,
    frame: null,
    width,
    height,
  };
}

async function prepareVideo(
  file: Blob,
  mimeType: SupportedVideoMimeType,
  frame: Blob | null | undefined,
  limits: MediaLimits,
  env?: MediaEnv,
): Promise<PreparedOriginal> {
  if (!frame || frame.size === 0) {
    throw new MediaUploadError("動画にはサムネイル画像を添えてください");
  }
  const sniffed = await sniffBlob(frame);
  if (sniffed?.kind !== "image") {
    throw new MediaUploadError("サムネイルが画像ではありません");
  }
  if (!isWithinFileLimit("image", frame.size, limits)) {
    throw new MediaUploadError("サムネイル画像が大きすぎます", 413);
  }
  const {
    bytes,
    mimeType: frameMimeType,
    width,
    height,
  } = await readImage(frame, sniffed.mimeType, env);
  return {
    // 動画はメモリ上にコピーを作らず Blob のまま R2 に渡す
    body: file,
    mimeType,
    sizeBytes: file.size,
    frame: { bytes, mimeType: frameMimeType },
    // 動画の寸法は記録できないため、切り出した場面の寸法を表示レイアウト用に使う
    width,
    height,
  };
}

type MediaAssetPlacement = {
  assetId: string;
  recordType: string;
  recordId: string;
  catId: string | null;
  /** アップロードしたユーザー。下書きでは必須（本人だけが扱える） */
  uploadedByUserId?: string | null;
  objectKey: string;
  /** 省略時は同一レコード内の末尾 */
  sortOrder?: number;
};

/**
 * ファイルを検証・加工して R2 に保存し、`media_assets` 行を作成する。
 * サムネイルはここでは作らない。呼んだ側が、応答を返した後に `createThumbnails`（`../application/thumbnails.ts`）で
 * 作る。呼ばなくても、定期実行が作る。
 * 検証エラーは MediaUploadError として投げる
 */
export async function storeMediaAsset(
  input: StoreMediaAssetInput,
  env?: MediaEnv,
): Promise<MediaAsset> {
  const { recordType, recordId, catId } = input;
  const assetId = crypto.randomUUID();
  return storeMediaFile(
    input,
    {
      assetId,
      recordType,
      recordId,
      catId,
      objectKey: buildObjectKey(recordType, recordId, assetId),
    },
    env,
  );
}

/**
 * 記録に紐付けない下書きとして保存する。フォームでファイルを選んだ時点で呼び、
 * 記録の保存時に `syncRecordMedia` で記録へ紐付ける。下書きはアップロードした
 * ユーザー（`uploadedByUserId`）だけが参照・削除・添付できる
 */
export async function storePendingMediaAsset(
  input: StoreMediaFileInput,
  uploadedByUserId: string,
): Promise<MediaAsset> {
  const assetId = crypto.randomUUID();
  return storeMediaFile(input, {
    assetId,
    recordType: PENDING_MEDIA_RECORD_TYPE,
    recordId: assetId,
    catId: null,
    uploadedByUserId,
    objectKey: buildPendingObjectKey(assetId),
    sortOrder: 0,
  });
}

async function storeMediaFile(
  input: StoreMediaFileInput,
  placement: MediaAssetPlacement,
  env?: MediaEnv,
): Promise<MediaAsset> {
  const { file } = input;
  const { assetId, recordType, recordId, catId, uploadedByUserId, objectKey } =
    placement;
  if (file.size === 0) {
    throw new MediaUploadError("ファイルが空です");
  }

  const limits = resolveMediaLimits();
  const sniffed = await sniffBlob(file);
  if (!sniffed) {
    throw new MediaUploadError(
      "対応していない形式です（画像は JPEG／PNG／WebP／GIF／HEIC、動画は MP4／WebM／MOV）",
      415,
    );
  }
  if (!isWithinFileLimit(sniffed.kind, file.size, limits)) {
    throw new MediaUploadError(
      `${sniffed.kind === "video" ? "動画" : "画像"}は ${formatBytes(
        maxBytesForKind(sniffed.kind, limits),
      )} 以下にしてください`,
      413,
    );
  }

  const prepared =
    sniffed.kind === "image"
      ? await prepareImage(file, sniffed.mimeType, env)
      : await prepareVideo(
          file,
          sniffed.mimeType,
          input.thumbnail,
          limits,
          env,
        );
  const frameBytes = prepared.frame?.bytes.byteLength ?? 0;

  const usedBytes = await sumMediaStorageBytes(env?.DB);
  // これから作るサムネイルの大きさはまだわからない。写真に比べて小さいため、この確認には含めない
  const additionalBytes = prepared.sizeBytes + frameBytes;
  if (!hasStorageCapacity(usedBytes, additionalBytes, limits)) {
    throw new MediaUploadError(
      `保存容量の上限（${formatBytes(limits.storageLimitBytes)}）を超えるためアップロードできません`,
      507,
    );
  }

  const bucket = getBucket(env);

  try {
    // 片方の put だけ成功した場合も catch で両方のキーを片付けるため、両方が完了するまで待つ
    // （Promise.all だと先に失敗した時点で抜けてしまい、進行中の put が後から残る）
    const putResults = await Promise.allSettled([
      bucket.put(objectKey, prepared.body, {
        httpMetadata: { contentType: prepared.mimeType },
      }),
      ...(prepared.frame
        ? [
            bucket.put(videoFrameObjectKeyOf(objectKey), prepared.frame.bytes, {
              httpMetadata: { contentType: prepared.frame.mimeType },
            }),
          ]
        : []),
    ]);
    for (const result of putResults) {
      if (result.status === "rejected") {
        throw result.reason;
      }
    }

    const db = getDb(env?.DB);
    const sortOrder =
      placement.sortOrder ??
      (await nextMediaSortOrder(recordType, recordId, env?.DB));
    // 呼び出し元での確認の後に記録が論理削除された場合に、削除済みの記録へ添付しないよう、
    // 挿入の文の中でも記録が削除されずにあることを確かめる
    const [created] = await insertWhere(
      db,
      mediaAssets,
      {
        id: assetId,
        catId,
        uploadedByUserId: uploadedByUserId ?? null,
        recordType,
        recordId,
        objectKey,
        mimeType: prepared.mimeType,
        sizeBytes: prepared.sizeBytes,
        thumbnailSizeBytes: frameBytes,
        thumbnailAttempts: 0,
        width: prepared.width,
        height: prepared.height,
        sortOrder,
      },
      liveMediaRecordCondition(recordType, recordId),
    ).returning();
    if (!created) {
      throw new MediaUploadError("添付先のレコードが見つかりませんでした", 404);
    }
    return created;
  } catch (error) {
    // R2 への保存が一部失敗した場合や行の作成に失敗した場合は、R2 に置いたオブジェクトを片付ける
    // （存在しないキーの削除は何もしないので、両方まとめて消してよい。失敗しても元のエラーを優先する）
    await bucket
      .delete([objectKey, videoFrameObjectKeyOf(objectKey)])
      .catch(() => {});
    throw error;
  }
}

/**
 * R2 に保存したメディアの元データを読み出す。オブジェクトがなければ null。
 * 共通のごはん商品を家に追加するときに、その画像を家の商品の画像として保存し直すためと、
 * サムネイルを作るために使う
 */
export async function readMediaObject(
  objectKey: string,
  env?: MediaEnv,
): Promise<Blob | null> {
  const object = await getBucket(env).get(objectKey);
  return object ? object.blob() : null;
}

/** R2 の写真・動画だけを消す。`media_assets` の行を先に消したときに使う。存在しないキーは無視される */
export async function deleteMediaObjects(
  objectKeys: string[],
  env?: MediaEnv,
): Promise<void> {
  if (objectKeys.length === 0) {
    return;
  }
  const bucket = getBucket(env);
  for (const keys of chunk(objectKeys, R2_MAX_DELETE_KEYS)) {
    await bucket.delete(keys);
  }
}

/**
 * 指定した行の R2 オブジェクトと `media_assets` 行を削除する。
 * R2 の削除に失敗した場合は行を残して例外を投げる（行だけ消えて参照先のない状態を避ける）
 */
export async function deleteMediaAssetRows(
  assets: MediaAsset[],
  env?: MediaEnv,
): Promise<void> {
  if (assets.length === 0) {
    return;
  }
  await deleteMediaObjects(assets.flatMap(mediaObjectKeysOf), env);
  const db = getDb(env?.DB);
  const assetIds = assets.map((asset) => asset.id);
  // cats.profile_media_asset_id・users.icon_media_asset_id から参照されている行は先に参照を外す（外部キー制約）
  await detachProfileImages(assetIds, env?.DB);
  await detachUserIcons(assetIds, env?.DB);
  // D1 のバインドパラメーター上限を超えないよう分割して削除する
  for (const ids of chunkForBoundParameters(assetIds)) {
    await db.delete(mediaAssets).where(inArray(mediaAssets.id, ids));
  }
  // サムネイルを作っている途中だったものは、上で R2 から消した後、行を消すまでの間に置かれることがある。
  // 行を消した後に置かれたものは、作った側が消す
  await deleteMediaObjects(
    assets
      .filter((asset) => asset.thumbnailAttempts !== null)
      .flatMap(mediaObjectKeysOf),
    env,
  );
}

/**
 * 指定した猫に紐付くすべてのメディアを削除する。猫の削除時に呼ぶ
 */
export async function deleteMediaAssetsByCat(
  catId: string,
  env?: MediaEnv,
): Promise<void> {
  const db = getDb(env?.DB);
  const rows = await db
    .select()
    .from(mediaAssets)
    .where(eq(mediaAssets.catId, catId));
  await deleteMediaAssetRows(rows, env);
}

/**
 * 指定レコードに紐付くメディアをまとめて削除する。
 * 各記録の削除アクションは、レコード本体を削除する前にこの関数を呼ぶ
 */
export async function deleteMediaAssetsByRecord(
  recordType: string,
  recordId: string,
  env?: MediaEnv,
): Promise<void> {
  const db = getDb(env?.DB);
  const rows = await db
    .select()
    .from(mediaAssets)
    .where(
      and(
        eq(mediaAssets.recordType, recordType),
        eq(mediaAssets.recordId, recordId),
      ),
    );
  await deleteMediaAssetRows(rows, env);
}

/**
 * 同じ種別の複数のレコードに紐付くメディアをまとめて削除する。家の削除で一緒に消した
 * ごはん商品・支出記録の画像を消すときに呼ぶ。`recordType` で絞るため、ほかの種別
 * （共通のごはん商品の `catalog_food_product` など）のメディアは消さない
 */
export async function deleteMediaAssetsByRecords(
  recordType: string,
  recordIds: string[],
  env?: MediaEnv,
): Promise<void> {
  const grouped = await listMediaAssetsByRecords(
    recordType,
    recordIds,
    env?.DB,
  );
  await deleteMediaAssetRows([...grouped.values()].flat(), env);
}

/**
 * 記録に紐付く前の下書きを 1 件削除する。下書き以外（記録に紐付いたもの）や、
 * 別のユーザーがアップロードした下書きは削除しない。
 * フォームで選んだファイルを保存前に取り消したときに呼ぶ
 */
export async function deletePendingMediaAsset(
  assetId: string,
  userId: string,
  env?: MediaEnv,
): Promise<void> {
  const db = getDb(env?.DB);
  const rows = await db
    .select()
    .from(mediaAssets)
    .where(
      and(
        eq(mediaAssets.id, assetId),
        eq(mediaAssets.recordType, PENDING_MEDIA_RECORD_TYPE),
        eq(mediaAssets.uploadedByUserId, userId),
      ),
    )
    .limit(1);
  await deleteMediaAssetRows(rows, env);
}

/** 放置された下書きを削除するまでの猶予 */
export const PENDING_MEDIA_TTL_MS = 24 * 60 * 60 * 1000;

/**
 * 記録に紐付かないまま猶予を過ぎた下書き（フォームを保存せずに離れた場合など）を削除する。
 * 下書きも保存容量に数えるため、アップロードのたびに呼んで溜まらないようにする
 */
export async function deleteStalePendingMediaAssets(
  now: Date = new Date(),
): Promise<void> {
  const db = getDb();
  const rows = await db
    .select()
    .from(mediaAssets)
    .where(
      and(
        eq(mediaAssets.recordType, PENDING_MEDIA_RECORD_TYPE),
        lt(
          mediaAssets.createdAt,
          new Date(now.getTime() - PENDING_MEDIA_TTL_MS),
        ),
      ),
    )
    .limit(100);
  await deleteMediaAssetRows(rows);
}
