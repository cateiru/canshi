import { and, desc, eq, isNull, max, sql } from "drizzle-orm";
import { getDb } from "@/db/client";
import type { DateRange } from "@/db/dateRange";
import {
  belongsTo,
  catIdsTable,
  countRecords,
  type RecordPageColumns,
  type RecordPageRequest,
  selectRecordPages,
  selectRecordsInRange,
} from "@/db/recordPages";
import { type CleaningRecord, cleaningRecords } from "@/db/schema";

export async function listCleaningRecords(cleaningTargetId: string) {
  const db = getDb();
  return db
    .select()
    .from(cleaningRecords)
    .where(
      and(
        eq(cleaningRecords.cleaningTargetId, cleaningTargetId),
        isNull(cleaningRecords.deletedAt),
      ),
    )
    .orderBy(desc(cleaningRecords.performedAt));
}

export async function getCleaningRecordById(id: string) {
  const db = getDb();
  const [record] = await db
    .select()
    .from(cleaningRecords)
    .where(and(eq(cleaningRecords.id, id), isNull(cleaningRecords.deletedAt)))
    .limit(1);
  return record ?? null;
}

/** 猫の掃除の記録を ID で 1 件読む。別の猫の記録・見つからなければ null */
export async function getCleaningRecordForCat(
  catId: string,
  id: string,
  d1?: D1Database,
): Promise<CleaningRecord | null> {
  const [record] = await getDb(d1)
    .select()
    .from(cleaningRecords)
    .where(
      and(
        eq(cleaningRecords.id, id),
        eq(cleaningRecords.catId, catId),
        isNull(cleaningRecords.deletedAt),
      ),
    )
    .limit(1);
  return record ?? null;
}

const PAGE_COLUMNS: RecordPageColumns<typeof cleaningRecords> = {
  owner: ({ cleaningTargetId }) => cleaningTargetId,
  at: ({ performedAt }) => performedAt,
};

/**
 * 複数の掃除対象の記録を、掃除対象ごとに 1 ページずつ、新しい順に読む
 * （掃除対象を参照できるかは呼び出し元で確かめる）
 */
export function listCleaningRecordPages(
  cleaningTargetIds: readonly string[],
  page: RecordPageRequest,
  d1?: D1Database,
) {
  return selectRecordPages(
    getDb(d1),
    cleaningRecords,
    cleaningTargetIds,
    page,
    PAGE_COLUMNS,
  );
}

/** 複数の掃除対象の、記録の件数 */
export function countCleaningRecords(
  cleaningTargetIds: readonly string[],
  d1?: D1Database,
): Promise<Map<string, number>> {
  return countRecords(
    getDb(d1),
    cleaningRecords,
    cleaningTargetIds,
    PAGE_COLUMNS,
  );
}

/** 掃除対象の ID → 期間内の記録の実施日時。古い順。記録のない掃除対象は含まない */
export function listCleaningTimes(
  cleaningTargetIds: readonly string[],
  range: DateRange,
  d1?: D1Database,
): Promise<Map<string, Pick<CleaningRecord, "performedAt">[]>> {
  return selectRecordsInRange(
    getDb(d1),
    cleaningRecords,
    cleaningTargetIds,
    range,
    ["performedAt"],
    PAGE_COLUMNS,
  );
}

/** 掃除対象の ID → 前回の実施日時。記録のない掃除対象は含まない */
export async function listLastCleanedAt(
  cleaningTargetIds: readonly string[],
  d1?: D1Database,
): Promise<Map<string, Date>> {
  const cleaningTargetId = sql<string>`cat_ids.value`;
  const rows = await getDb(d1)
    .select({
      cleaningTargetId,
      lastPerformedAt: max(cleaningRecords.performedAt),
    })
    .from(catIdsTable(cleaningTargetIds))
    .innerJoin(cleaningRecords, belongsTo(cleaningRecords, PAGE_COLUMNS))
    .groupBy(cleaningTargetId);
  return new Map(
    rows.flatMap(({ cleaningTargetId, lastPerformedAt }) =>
      lastPerformedAt ? [[cleaningTargetId, lastPerformedAt] as const] : [],
    ),
  );
}
