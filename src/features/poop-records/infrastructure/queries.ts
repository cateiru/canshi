import { and, desc, eq, isNull } from "drizzle-orm";
import { getDb } from "@/db/client";
import type { DateRange } from "@/db/dateRange";
import {
  countRecords,
  type RecordPageRequest,
  selectRecordPages,
  selectRecordsInRange,
} from "@/db/recordPages";
import { type PoopRecord, poopRecords } from "@/db/schema";

export async function listPoopRecords(catId: string) {
  const db = getDb();
  return db
    .select()
    .from(poopRecords)
    .where(and(eq(poopRecords.catId, catId), isNull(poopRecords.deletedAt)))
    .orderBy(desc(poopRecords.occurredAt));
}

export async function getPoopRecordById(id: string) {
  const db = getDb();
  const [record] = await db
    .select()
    .from(poopRecords)
    .where(and(eq(poopRecords.id, id), isNull(poopRecords.deletedAt)))
    .limit(1);
  return record ?? null;
}

/** 猫のうんちの記録を ID で 1 件読む。別の猫の記録・見つからなければ null */
export async function getPoopRecordForCat(
  catId: string,
  id: string,
  d1?: D1Database,
): Promise<PoopRecord | null> {
  const [record] = await getDb(d1)
    .select()
    .from(poopRecords)
    .where(
      and(
        eq(poopRecords.id, id),
        eq(poopRecords.catId, catId),
        isNull(poopRecords.deletedAt),
      ),
    )
    .limit(1);
  return record ?? null;
}

/**
 * 複数の猫のうんちの記録を、猫ごとに 1 ページずつ、新しい順に読む
 * （猫を参照できるかは呼び出し元で確かめる）
 */
export function listPoopRecordPages(
  catIds: readonly string[],
  page: RecordPageRequest,
  d1?: D1Database,
) {
  return selectRecordPages(getDb(d1), poopRecords, catIds, page);
}

/** 複数の猫のうんちの記録の件数 */
export function countPoopRecords(
  catIds: readonly string[],
  d1?: D1Database,
): Promise<Map<string, number>> {
  return countRecords(getDb(d1), poopRecords, catIds);
}

/** グラフの 1 点分 */
export type PoopChartRecord = Pick<
  PoopRecord,
  "id" | "occurredAt" | "consistency"
>;

/** 猫の ID → 期間内のうんちの記録（グラフに使う項目だけ）。古い順。記録のない猫は含まない */
export function listPoopChartRecords(
  catIds: readonly string[],
  range: DateRange,
  d1?: D1Database,
): Promise<Map<string, PoopChartRecord[]>> {
  return selectRecordsInRange(getDb(d1), poopRecords, catIds, range, [
    "id",
    "occurredAt",
    "consistency",
  ]);
}
