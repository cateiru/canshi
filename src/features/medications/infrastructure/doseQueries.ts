import { and, desc, eq, isNull } from "drizzle-orm";
import { getDb } from "@/db/client";
import {
  countRecords,
  type RecordPageColumns,
  type RecordPageRequest,
  selectRecordPages,
} from "@/db/recordPages";
import { type MedicationDose, medicationDoses } from "@/db/schema";

export async function listMedicationDoses(medicationId: string) {
  const db = getDb();
  return db
    .select()
    .from(medicationDoses)
    .where(
      and(
        eq(medicationDoses.medicationId, medicationId),
        isNull(medicationDoses.deletedAt),
      ),
    )
    .orderBy(desc(medicationDoses.occurredAt));
}

export async function getMedicationDoseById(id: string) {
  const db = getDb();
  const [dose] = await db
    .select()
    .from(medicationDoses)
    .where(and(eq(medicationDoses.id, id), isNull(medicationDoses.deletedAt)))
    .limit(1);
  return dose ?? null;
}

/** 猫の投薬の記録を ID で 1 件読む。別の猫の記録・見つからなければ null */
export async function getMedicationDoseForCat(
  catId: string,
  id: string,
  d1?: D1Database,
): Promise<MedicationDose | null> {
  const [record] = await getDb(d1)
    .select()
    .from(medicationDoses)
    .where(
      and(
        eq(medicationDoses.id, id),
        eq(medicationDoses.catId, catId),
        isNull(medicationDoses.deletedAt),
      ),
    )
    .limit(1);
  return record ?? null;
}

const PAGE_COLUMNS: RecordPageColumns<typeof medicationDoses> = {
  owner: ({ medicationId }) => medicationId,
  at: ({ occurredAt }) => occurredAt,
};

/**
 * 複数の服薬予定の投薬実績を、服薬予定ごとに 1 ページずつ、新しい順に読む
 * （服薬予定を参照できるかは呼び出し元で確かめる）
 */
export function listMedicationDosePages(
  medicationIds: readonly string[],
  page: RecordPageRequest,
  d1?: D1Database,
) {
  return selectRecordPages(
    getDb(d1),
    medicationDoses,
    medicationIds,
    page,
    PAGE_COLUMNS,
  );
}

/** 複数の服薬予定の、投薬実績の件数 */
export function countMedicationDoses(
  medicationIds: readonly string[],
  d1?: D1Database,
): Promise<Map<string, number>> {
  return countRecords(getDb(d1), medicationDoses, medicationIds, PAGE_COLUMNS);
}
