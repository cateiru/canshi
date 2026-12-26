import { and, asc, eq, inArray, isNotNull, lt, or, sql } from "drizzle-orm";
import { chunkForBoundParameters, D1_MAX_BOUND_PARAMETERS } from "@/db/batch";
import { getDb } from "@/db/client";
import { type MediaAsset, mediaAssets } from "@/db/schema";
import { MAX_THUMBNAIL_ATTEMPTS } from "../domain/thumbnailQueue";

const ORDER = [asc(mediaAssets.sortOrder), asc(mediaAssets.createdAt)];

export async function getMediaAssetById(
  id: string,
  d1?: D1Database,
): Promise<MediaAsset | null> {
  const db = getDb(d1);
  const [asset] = await db
    .select()
    .from(mediaAssets)
    .where(eq(mediaAssets.id, id))
    .limit(1);
  return asset ?? null;
}

/** ID → メディア。猫のプロフィール画像のように、1 枚を ID で参照するものをまとめて読む */
export async function listMediaAssetsByIds(
  ids: readonly string[],
  d1?: D1Database,
): Promise<Map<string, MediaAsset>> {
  const db = getDb(d1);
  const byId = new Map<string, MediaAsset>();
  for (const chunk of chunkForBoundParameters([...new Set(ids)])) {
    const rows = await db
      .select()
      .from(mediaAssets)
      .where(inArray(mediaAssets.id, chunk));
    for (const row of rows) {
      byId.set(row.id, row);
    }
  }
  return byId;
}

/** `createdBefore` より前に保存して、まだサムネイルを作れていないもの。試した回数の少ない順・古い順 */
export async function listMediaAssetsWaitingForThumbnail(
  { createdBefore, limit }: { createdBefore: Date; limit: number },
  d1?: D1Database,
): Promise<MediaAsset[]> {
  return getDb(d1)
    .select()
    .from(mediaAssets)
    .where(
      and(
        // 部分インデックス（`media_assets_thumbnail_attempts_idx`）を使うための条件
        isNotNull(mediaAssets.thumbnailAttempts),
        lt(mediaAssets.thumbnailAttempts, MAX_THUMBNAIL_ATTEMPTS),
        lt(mediaAssets.createdAt, createdBefore),
      ),
    )
    .orderBy(asc(mediaAssets.thumbnailAttempts), asc(mediaAssets.createdAt))
    .limit(limit);
}

export async function listMediaAssetsByRecord(
  recordType: string,
  recordId: string,
  d1?: D1Database,
): Promise<MediaAsset[]> {
  const db = getDb(d1);
  return db
    .select()
    .from(mediaAssets)
    .where(
      and(
        eq(mediaAssets.recordType, recordType),
        eq(mediaAssets.recordId, recordId),
      ),
    )
    .orderBy(...ORDER);
}

/**
 * 複数レコード分のメディアをまとめて取得し、recordId ごとにグループ化して返す。
 * 一覧ページで N+1 クエリにならないようにするためのもの
 */
export async function listMediaAssetsByRecords(
  recordType: string,
  recordIds: string[],
  d1?: D1Database,
): Promise<Map<string, MediaAsset[]>> {
  const grouped = new Map<string, MediaAsset[]>();
  if (recordIds.length === 0) {
    return grouped;
  }
  const db = getDb(d1);
  // D1 のバインドパラメーター上限を超えないよう、recordType の 1 個分を差し引いて分割する。
  // レコード単位で分割するので、同じレコードのメディアが複数のチャンクにまたがることはない
  for (const ids of chunkForBoundParameters(recordIds, 1)) {
    const rows = await db
      .select()
      .from(mediaAssets)
      .where(
        and(
          eq(mediaAssets.recordType, recordType),
          inArray(mediaAssets.recordId, ids),
        ),
      )
      .orderBy(...ORDER);
    for (const row of rows) {
      const list = grouped.get(row.recordId) ?? [];
      list.push(row);
      grouped.set(row.recordId, list);
    }
  }
  return grouped;
}

/** 元データとサムネイルを合わせた現在の使用容量（バイト） */
/** 指定したレコードのうち、メディアが 1 件以上あるレコードの ID */
export async function listRecordIdsWithMedia(
  recordType: string,
  recordIds: string[],
  d1?: D1Database,
): Promise<Set<string>> {
  const db = getDb(d1);
  const withMedia = new Set<string>();
  // recordType の分を 1 個予約し、ID は D1 のバインド上限に収まるよう分割する
  for (const ids of chunkForBoundParameters(recordIds, 1)) {
    const rows = await db
      .selectDistinct({ recordId: mediaAssets.recordId })
      .from(mediaAssets)
      .where(
        and(
          eq(mediaAssets.recordType, recordType),
          inArray(mediaAssets.recordId, ids),
        ),
      );
    for (const row of rows) {
      withMedia.add(row.recordId);
    }
  }
  return withMedia;
}

export async function sumMediaStorageBytes(d1?: D1Database): Promise<number> {
  const db = getDb(d1);
  const [row] = await db
    .select({
      total: sql<number>`coalesce(sum(${mediaAssets.sizeBytes}), 0) + coalesce(sum(${mediaAssets.thumbnailSizeBytes}), 0)`,
    })
    .from(mediaAssets);
  return Number(row?.total ?? 0);
}

/** 同一レコード内で次に使う表示順 */
export async function nextMediaSortOrder(
  recordType: string,
  recordId: string,
  d1?: D1Database,
): Promise<number> {
  const db = getDb(d1);
  const [row] = await db
    .select({
      max: sql<number | null>`max(${mediaAssets.sortOrder})`,
    })
    .from(mediaAssets)
    .where(
      and(
        eq(mediaAssets.recordType, recordType),
        eq(mediaAssets.recordId, recordId),
      ),
    );
  return row?.max == null ? 0 : Number(row.max) + 1;
}

export type MediaRecordRef = { recordType: string; recordId: string };

/**
 * 記録種別をまたいで複数レコードのメディアをまとめて取得する（タイムライン用）。
 * `${recordType}:${recordId}` をキーにしたマップで返す
 */
export async function listMediaAssetsForRecords(
  refs: MediaRecordRef[],
  d1?: D1Database,
): Promise<Map<string, MediaAsset[]>> {
  const grouped = new Map<string, MediaAsset[]>();
  if (refs.length === 0) {
    return grouped;
  }
  const idsByType = new Map<string, string[]>();
  for (const ref of refs) {
    const ids = idsByType.get(ref.recordType) ?? [];
    ids.push(ref.recordId);
    idsByType.set(ref.recordType, ids);
  }
  const db = getDb(d1);
  for (const batch of packRecordRefs(idsByType)) {
    const rows = await db
      .select()
      .from(mediaAssets)
      .where(
        or(
          ...batch.map(([recordType, ids]) =>
            and(
              eq(mediaAssets.recordType, recordType),
              inArray(mediaAssets.recordId, ids),
            ),
          ),
        ),
      )
      .orderBy(...ORDER);
    for (const row of rows) {
      const key = mediaRecordKey(row.recordType, row.recordId);
      const list = grouped.get(key) ?? [];
      list.push(row);
      grouped.set(key, list);
    }
  }
  return grouped;
}

type RecordTypeClause = [recordType: string, recordIds: string[]];

/**
 * 記録種別ごとの ID 一覧を、1 クエリあたりのバインドパラメーター数
 * （種別ごとに `recordType` の 1 個 + ID の個数）が D1 の上限に収まるようにまとめる。
 * レコード単位で分けるので、同じレコードのメディアが複数のクエリにまたがることはない
 */
export function packRecordRefs(
  idsByType: Map<string, string[]>,
): RecordTypeClause[][] {
  const batches: RecordTypeClause[][] = [];
  let current: RecordTypeClause[] = [];
  let currentParameters = 0;
  for (const [recordType, allIds] of idsByType) {
    for (const ids of chunkForBoundParameters(allIds, 1)) {
      const parameters = ids.length + 1;
      if (currentParameters + parameters > D1_MAX_BOUND_PARAMETERS) {
        batches.push(current);
        current = [];
        currentParameters = 0;
      }
      current.push([recordType, ids]);
      currentParameters += parameters;
    }
  }
  if (current.length > 0) {
    batches.push(current);
  }
  return batches;
}

export function mediaRecordKey(recordType: string, recordId: string) {
  return `${recordType}:${recordId}`;
}
