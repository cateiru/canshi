import { and, desc, eq, inArray, isNull } from "drizzle-orm";
import { chunkForBoundParameters } from "@/db/batch";
import { getDb } from "@/db/client";
import {
  countRecords,
  type RecordPageColumns,
  type RecordPageRequest,
  selectRecordPages,
} from "@/db/recordPages";
import { type Symptom, symptoms } from "@/db/schema";

export async function listSymptoms(catId: string) {
  const db = getDb();
  return db
    .select()
    .from(symptoms)
    .where(and(eq(symptoms.catId, catId), isNull(symptoms.deletedAt)))
    .orderBy(desc(symptoms.onsetAt));
}

export async function getSymptomById(id: string) {
  const db = getDb();
  const [symptom] = await db
    .select()
    .from(symptoms)
    .where(and(eq(symptoms.id, id), isNull(symptoms.deletedAt)))
    .limit(1);
  return symptom ?? null;
}

/** 猫の症状の記録を ID で 1 件読む。別の猫の記録・見つからなければ null */
export async function getSymptomForCat(
  catId: string,
  id: string,
  d1?: D1Database,
): Promise<Symptom | null> {
  const [record] = await getDb(d1)
    .select()
    .from(symptoms)
    .where(
      and(
        eq(symptoms.id, id),
        eq(symptoms.catId, catId),
        isNull(symptoms.deletedAt),
      ),
    )
    .limit(1);
  return record ?? null;
}

const PAGE_COLUMNS: RecordPageColumns<typeof symptoms> = {
  owner: ({ catId }) => catId,
  at: ({ onsetAt }) => onsetAt,
};

/**
 * 複数の猫の症状の記録を、猫ごとに 1 ページずつ、新しい順に読む
 * （猫を参照できるかは呼び出し元で確かめる）
 */
export function listSymptomPages(
  catIds: readonly string[],
  page: RecordPageRequest,
  d1?: D1Database,
) {
  return selectRecordPages(getDb(d1), symptoms, catIds, page, PAGE_COLUMNS);
}

/** 複数の猫の症状の記録の件数 */
export function countSymptoms(
  catIds: readonly string[],
  d1?: D1Database,
): Promise<Map<string, number>> {
  return countRecords(getDb(d1), symptoms, catIds, PAGE_COLUMNS);
}

/**
 * 症状の記録を ID でまとめて読む。削除した記録は含まない。
 * ID は、参照できることを確かめた記録（薬・通院）が持つものだけを渡すこと
 */
export async function listSymptomsByIds(
  ids: readonly string[],
  d1?: D1Database,
): Promise<Map<string, Symptom>> {
  const db = getDb(d1);
  const rows = await Promise.all(
    chunkForBoundParameters([...new Set(ids)]).map((chunk) =>
      db
        .select()
        .from(symptoms)
        .where(and(inArray(symptoms.id, chunk), isNull(symptoms.deletedAt))),
    ),
  );
  return new Map(rows.flat().map((symptom) => [symptom.id, symptom]));
}
