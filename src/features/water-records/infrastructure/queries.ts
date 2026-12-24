import { and, eq, isNull } from "drizzle-orm";
import { getDb } from "@/db/client";
import {
  countRecords,
  type RecordPage,
  type RecordPageRequest,
  selectRecordPages,
} from "@/db/recordPages";
import { type WaterRecord, waterRecords } from "@/db/schema";

/** 猫の飲水の記録を ID で 1 件読む。別の猫の記録・見つからなければ null */
export async function getWaterRecordForCat(
  catId: string,
  id: string,
  d1?: D1Database,
): Promise<WaterRecord | null> {
  const [record] = await getDb(d1)
    .select()
    .from(waterRecords)
    .where(
      and(
        eq(waterRecords.id, id),
        eq(waterRecords.catId, catId),
        isNull(waterRecords.deletedAt),
      ),
    )
    .limit(1);
  return record ?? null;
}

/**
 * 複数の猫の飲水の記録を、猫ごとに 1 ページずつ新しい順に読む。猫が増えても D1 への往復は増えない。
 * 猫を参照できるかは、呼び出し元で確かめておくこと
 */
export async function listWaterRecordPages(
  catIds: readonly string[],
  page: RecordPageRequest,
  d1?: D1Database,
): Promise<Map<string, RecordPage<WaterRecord>>> {
  return selectRecordPages(getDb(d1), waterRecords, catIds, page);
}

/** 複数の猫の飲水の記録の件数を、猫ごとに数える。猫を参照できるかは、呼び出し元で確かめておくこと */
export async function countWaterRecords(
  catIds: readonly string[],
  d1?: D1Database,
): Promise<Map<string, number>> {
  return countRecords(getDb(d1), waterRecords, catIds);
}
