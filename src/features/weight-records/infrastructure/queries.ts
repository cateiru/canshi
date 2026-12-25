import { and, desc, eq, isNull } from "drizzle-orm";
import { getDb } from "@/db/client";
import type { DateRange } from "@/db/dateRange";
import {
  countRecords,
  type RecordPageRequest,
  selectRecordPages,
  selectRecordsInRange,
} from "@/db/recordPages";
import { type WeightRecord, weightRecords } from "@/db/schema";

export async function listWeightRecords(catId: string) {
  const db = getDb();
  return db
    .select()
    .from(weightRecords)
    .where(and(eq(weightRecords.catId, catId), isNull(weightRecords.deletedAt)))
    .orderBy(desc(weightRecords.occurredAt));
}

export async function getWeightRecordById(id: string) {
  const db = getDb();
  const [record] = await db
    .select()
    .from(weightRecords)
    .where(and(eq(weightRecords.id, id), isNull(weightRecords.deletedAt)))
    .limit(1);
  return record ?? null;
}

/** 猫の体重の記録を ID で 1 件読む。別の猫の記録・見つからなければ null */
export async function getWeightRecordForCat(
  catId: string,
  id: string,
  d1?: D1Database,
): Promise<WeightRecord | null> {
  const [record] = await getDb(d1)
    .select()
    .from(weightRecords)
    .where(
      and(
        eq(weightRecords.id, id),
        eq(weightRecords.catId, catId),
        isNull(weightRecords.deletedAt),
      ),
    )
    .limit(1);
  return record ?? null;
}

/**
 * 複数の猫の体重の記録を、猫ごとに 1 ページずつ、新しい順に読む
 * （猫を参照できるかは呼び出し元で確かめる）
 */
export function listWeightRecordPages(
  catIds: readonly string[],
  page: RecordPageRequest,
  d1?: D1Database,
) {
  return selectRecordPages(getDb(d1), weightRecords, catIds, page);
}

/** 複数の猫の体重の記録の件数 */
export function countWeightRecords(
  catIds: readonly string[],
  d1?: D1Database,
): Promise<Map<string, number>> {
  return countRecords(getDb(d1), weightRecords, catIds);
}

/** グラフの 1 点分 */
export type WeightChartRecord = Pick<
  WeightRecord,
  "id" | "occurredAt" | "catWeightKg"
>;

/** 猫の ID → 期間内の体重の記録（グラフに使う項目だけ）。古い順。記録のない猫は含まない */
export function listWeightChartRecords(
  catIds: readonly string[],
  range: DateRange,
  d1?: D1Database,
): Promise<Map<string, WeightChartRecord[]>> {
  return selectRecordsInRange(getDb(d1), weightRecords, catIds, range, [
    "id",
    "occurredAt",
    "catWeightKg",
  ]);
}
