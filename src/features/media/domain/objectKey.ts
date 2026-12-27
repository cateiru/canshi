/**
 * R2 のオブジェクトキー命名規則。
 * `{recordType}/{recordId}/{assetId}` を元データ、その後ろに `.thumb.webp` を付けたものをサムネイル、`.frame` を付けたものを
 * 動画の 1 場面（サムネイルの元。サムネイルを作り終えたら消す）とする。
 * レコード単位でプレフィックスが揃うため、記録削除時に `list({ prefix })` でまとめて扱える。
 *
 * ただし、フォームで先にアップロードした下書き（`pending/{assetId}`）は、記録に紐付けた後も
 * キーを付け替えない（R2 はリネームできずコピーが必要なため）。削除は常に `media_assets` 行の
 * `objectKey` を使って行う。
 */

const KEY_SEGMENT_PATTERN = /^[A-Za-z0-9_-]+$/;

const THUMBNAIL_KEY_SUFFIX = ".thumb.webp";
const VIDEO_FRAME_KEY_SUFFIX = ".frame";

function assertSegment(name: string, value: string) {
  if (!KEY_SEGMENT_PATTERN.test(value)) {
    throw new Error(`${name} にオブジェクトキーに使えない文字が含まれています`);
  }
}

export function buildRecordPrefix(recordType: string, recordId: string) {
  assertSegment("recordType", recordType);
  assertSegment("recordId", recordId);
  return `${recordType}/${recordId}/`;
}

export function buildObjectKey(
  recordType: string,
  recordId: string,
  assetId: string,
) {
  assertSegment("assetId", assetId);
  return `${buildRecordPrefix(recordType, recordId)}${assetId}`;
}

/** 元データのキーから、サムネイルのキーを作る */
export function thumbnailObjectKeyOf(objectKey: string) {
  return `${objectKey}${THUMBNAIL_KEY_SUFFIX}`;
}

/** 動画の元データのキーから、1 場面の画像のキーを作る */
export function videoFrameObjectKeyOf(objectKey: string) {
  return `${objectKey}${VIDEO_FRAME_KEY_SUFFIX}`;
}

/**
 * 1 つのメディアが R2 に持ちうる、すべてのキー。削除するときに使う。サムネイルは後から作るため、行を読んだ時点で
 * なくても、消すまでの間に置かれることがある（存在しないキーの削除は、何も起こらない）
 */
export function mediaObjectKeysOf(asset: {
  objectKey: string;
  thumbnailObjectKey: string | null;
}): string[] {
  const keys = new Set([
    asset.objectKey,
    thumbnailObjectKeyOf(asset.objectKey),
    videoFrameObjectKeyOf(asset.objectKey),
  ]);
  if (asset.thumbnailObjectKey) {
    keys.add(asset.thumbnailObjectKey);
  }
  return [...keys];
}

/** レコードに紐付く前の下書きの置き場所 */
export const PENDING_KEY_PREFIX = "pending";

export function buildPendingObjectKey(assetId: string) {
  assertSegment("assetId", assetId);
  return `${PENDING_KEY_PREFIX}/${assetId}`;
}
