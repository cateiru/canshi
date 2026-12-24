import { and, desc, eq, isNull } from "drizzle-orm";
import { getDb } from "@/db/client";
import {
  countRecords,
  type RecordPageColumns,
  type RecordPageRequest,
  selectRecordPages,
} from "@/db/recordPages";
import { type BrushingRecord, brushingRecords } from "@/db/schema";

export async function listBrushingRecords(catId: string) {
  const db = getDb();
  return db
    .select()
    .from(brushingRecords)
    .where(
      and(eq(brushingRecords.catId, catId), isNull(brushingRecords.deletedAt)),
    )
    .orderBy(desc(brushingRecords.performedAt));
}

export async function getBrushingRecordById(id: string) {
  const db = getDb();
  const [record] = await db
    .select()
    .from(brushingRecords)
    .where(and(eq(brushingRecords.id, id), isNull(brushingRecords.deletedAt)))
    .limit(1);
  return record ?? null;
}

/** 猫のブラッシングの記録を ID で 1 件読む。別の猫の記録・見つからなければ null */
export async function getBrushingRecordForCat(
  catId: string,
  id: string,
  d1?: D1Database,
): Promise<BrushingRecord | null> {
  const [record] = await getDb(d1)
    .select()
    .from(brushingRecords)
    .where(
      and(
        eq(brushingRecords.id, id),
        eq(brushingRecords.catId, catId),
        isNull(brushingRecords.deletedAt),
      ),
    )
    .limit(1);
  return record ?? null;
}

const PAGE_COLUMNS: RecordPageColumns<typeof brushingRecords> = {
  owner: ({ catId }) => catId,
  at: ({ performedAt }) => performedAt,
};

/**
 * 複数の猫のブラッシングの記録を、猫ごとに 1 ページずつ、新しい順に読む
 * （猫を参照できるかは呼び出し元で確かめる）
 */
export function listBrushingRecordPages(
  catIds: readonly string[],
  page: RecordPageRequest,
  d1?: D1Database,
) {
  return selectRecordPages(
    getDb(d1),
    brushingRecords,
    catIds,
    page,
    PAGE_COLUMNS,
  );
}

/** 複数の猫のブラッシングの記録の件数 */
export function countBrushingRecords(
  catIds: readonly string[],
  d1?: D1Database,
): Promise<Map<string, number>> {
  return countRecords(getDb(d1), brushingRecords, catIds, PAGE_COLUMNS);
}
