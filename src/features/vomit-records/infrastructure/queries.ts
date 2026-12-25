import { and, desc, eq, isNull } from "drizzle-orm";
import { getDb } from "@/db/client";
import {
  countRecords,
  type RecordPageRequest,
  selectRecordPages,
} from "@/db/recordPages";
import { type VomitRecord, vomitRecords } from "@/db/schema";

export async function listVomitRecords(catId: string) {
  const db = getDb();
  return db
    .select()
    .from(vomitRecords)
    .where(and(eq(vomitRecords.catId, catId), isNull(vomitRecords.deletedAt)))
    .orderBy(desc(vomitRecords.occurredAt));
}

export async function getVomitRecordById(id: string) {
  const db = getDb();
  const [record] = await db
    .select()
    .from(vomitRecords)
    .where(and(eq(vomitRecords.id, id), isNull(vomitRecords.deletedAt)))
    .limit(1);
  return record ?? null;
}

/** 猫の嘔吐の記録を ID で 1 件読む。別の猫の記録・見つからなければ null */
export async function getVomitRecordForCat(
  catId: string,
  id: string,
  d1?: D1Database,
): Promise<VomitRecord | null> {
  const [record] = await getDb(d1)
    .select()
    .from(vomitRecords)
    .where(
      and(
        eq(vomitRecords.id, id),
        eq(vomitRecords.catId, catId),
        isNull(vomitRecords.deletedAt),
      ),
    )
    .limit(1);
  return record ?? null;
}

/**
 * 複数の猫の嘔吐の記録を、猫ごとに 1 ページずつ、新しい順に読む
 * （猫を参照できるかは呼び出し元で確かめる）
 */
export function listVomitRecordPages(
  catIds: readonly string[],
  page: RecordPageRequest,
  d1?: D1Database,
) {
  return selectRecordPages(getDb(d1), vomitRecords, catIds, page);
}

/** 複数の猫の嘔吐の記録の件数 */
export function countVomitRecords(
  catIds: readonly string[],
  d1?: D1Database,
): Promise<Map<string, number>> {
  return countRecords(getDb(d1), vomitRecords, catIds);
}
