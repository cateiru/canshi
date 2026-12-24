import { and, desc, eq, isNull } from "drizzle-orm";
import { getDb } from "@/db/client";
import { type RecordPage, selectRecordPages } from "@/db/recordPages";
import { type WaterRecord, waterRecords } from "@/db/schema";

export async function listWaterRecords(catId: string) {
  const db = getDb();
  return db
    .select()
    .from(waterRecords)
    .where(and(eq(waterRecords.catId, catId), isNull(waterRecords.deletedAt)))
    .orderBy(desc(waterRecords.occurredAt));
}

export async function getWaterRecordById(id: string) {
  const db = getDb();
  const [record] = await db
    .select()
    .from(waterRecords)
    .where(and(eq(waterRecords.id, id), isNull(waterRecords.deletedAt)))
    .limit(1);
  return record ?? null;
}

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
  page: { page: number; pageSize: number },
  d1?: D1Database,
): Promise<Map<string, RecordPage<WaterRecord>>> {
  return selectRecordPages(getDb(d1), waterRecords, catIds, page);
}
