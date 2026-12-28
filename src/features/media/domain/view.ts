import type { MediaAsset } from "@/db/schema";
import { type MediaKind, mediaKindOf } from "./mimeSniff";

/** 画面に写真・動画を表示するための情報 */
export type MediaAssetView = {
  id: string;
  mimeType: string;
  kind: MediaKind;
  width: number | null;
  height: number | null;
  /** 元データの配信 URL */
  url: string;
  /** サムネイルの配信 URL */
  thumbnailUrl: string;
};

/**
 * アップロードの API（`/api/media`・`/api/media/uploads`）の応答。DB の行（オブジェクトキーなどの内部情報）を
 * 直接返さないための型。スマホアプリも受け取るため、項目を減らさない
 */
export type UploadedMediaAsset = MediaAssetView & {
  recordType: string;
  recordId: string;
  catId: string | null;
  sizeBytes: number;
  sortOrder: number;
};

export function mediaUrl(assetId: string) {
  return `/media/${assetId}`;
}

export function mediaThumbnailUrl(assetId: string) {
  return `/media/${assetId}/thumbnail`;
}

export function toMediaAssetView(asset: MediaAsset): UploadedMediaAsset {
  return {
    id: asset.id,
    recordType: asset.recordType,
    recordId: asset.recordId,
    catId: asset.catId,
    mimeType: asset.mimeType,
    kind: mediaKindOf(asset.mimeType),
    sizeBytes: asset.sizeBytes,
    width: asset.width,
    height: asset.height,
    sortOrder: asset.sortOrder,
    url: mediaUrl(asset.id),
    thumbnailUrl: mediaThumbnailUrl(asset.id),
  };
}
