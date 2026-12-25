import { and, desc, eq, inArray, isNull, type SQL, sql } from "drizzle-orm";
import { getDb } from "@/db/client";
import {
  countRecords,
  type RecordPage,
  type RecordPageColumns,
  type RecordPageRequest,
  selectRecordPages,
} from "@/db/recordPages";
import { type MemoRecord, memoRecordLabels, memoRecords } from "@/db/schema";
import { JST_OFFSET_MS } from "@/features/shared/datetime";

/**
 * メモを並べる日時（秒）。日付を残したメモは残した日付、日付を残さないメモは作成日時を使う。
 * 日付は日本時間の時計の数字をそのまま UTC として保存し、作成日時は実際の UTC のため、
 * 作成日時に日本時間との差を足して日付と同じ形にそろえてから比べる
 */
export const memoRecordSortedAt = sortedAtOf(memoRecords);

function sortedAtOf({
  recordedAt,
  createdAt,
}: Pick<typeof memoRecords, "recordedAt" | "createdAt">): SQL {
  return sql`coalesce(${recordedAt}, ${createdAt} + ${JST_OFFSET_MS / 1000})`;
}

/**
 * 猫のメモを、日付を残したメモは日付、日付を残さないメモは作成日時で、新しい順に返す
 * （`memoRecordSortedAt` 参照）。同じ日時のメモは新しく作った順にする。
 * `labelId` を渡すと、そのラベルが付いたメモに絞り込む
 */
export async function listMemoRecords(
  catId: string,
  { labelId }: { labelId?: string } = {},
  d1?: D1Database,
) {
  const db = getDb(d1);
  return db
    .select()
    .from(memoRecords)
    .where(
      and(
        eq(memoRecords.catId, catId),
        isNull(memoRecords.deletedAt),
        labelId === undefined
          ? undefined
          : inArray(memoRecords.id, memoRecordIdsWithLabel(db, labelId)),
      ),
    )
    .orderBy(desc(memoRecordSortedAt), desc(memoRecords.createdAt));
}

/** 読むメモの絞り込み。`labelId` を渡すと、そのラベルが付いたメモだけを読む */
type MemoRecordFilter = { labelId: string | null };

/** 猫ごとのページで読む列。並び順は `memoRecordSortedAt` と同じ */
function pageColumns(
  db: ReturnType<typeof getDb>,
  { labelId }: MemoRecordFilter,
): RecordPageColumns<typeof memoRecords> {
  return {
    owner: ({ catId, id }, ownerId) =>
      labelId === null
        ? catId
        : (and(
            eq(catId, ownerId),
            inArray(id, memoRecordIdsWithLabel(db, labelId)),
          ) as SQL),
    at: sortedAtOf,
  };
}

/** 複数の猫のメモを、猫ごとに 1 ページずつ読む（`selectRecordPages`） */
export function listMemoRecordPages(
  catIds: readonly string[],
  page: RecordPageRequest,
  filter: MemoRecordFilter,
  d1?: D1Database,
): Promise<Map<string, RecordPage<MemoRecord>>> {
  const db = getDb(d1);
  return selectRecordPages(
    db,
    memoRecords,
    catIds,
    page,
    pageColumns(db, filter),
  );
}

/** 猫の ID → メモの件数 */
export function countMemoRecords(
  catIds: readonly string[],
  filter: MemoRecordFilter,
  d1?: D1Database,
): Promise<Map<string, number>> {
  const db = getDb(d1);
  return countRecords(db, memoRecords, catIds, pageColumns(db, filter));
}

function memoRecordIdsWithLabel(db: ReturnType<typeof getDb>, labelId: string) {
  return db
    .select({ id: memoRecordLabels.memoRecordId })
    .from(memoRecordLabels)
    .where(eq(memoRecordLabels.memoLabelId, labelId));
}

export async function getMemoRecordById(id: string) {
  const db = getDb();
  const [record] = await db
    .select()
    .from(memoRecords)
    .where(and(eq(memoRecords.id, id), isNull(memoRecords.deletedAt)))
    .limit(1);
  return record ?? null;
}

/** 猫のメモの記録を ID で 1 件読む。別の猫の記録・見つからなければ null */
export async function getMemoRecordForCat(
  catId: string,
  id: string,
  d1?: D1Database,
): Promise<MemoRecord | null> {
  const [record] = await getDb(d1)
    .select()
    .from(memoRecords)
    .where(
      and(
        eq(memoRecords.id, id),
        eq(memoRecords.catId, catId),
        isNull(memoRecords.deletedAt),
      ),
    )
    .limit(1);
  return record ?? null;
}
