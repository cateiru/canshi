import { and, asc, desc, eq, inArray, isNull } from "drizzle-orm";
import { chunkForBoundParameters } from "@/db/batch";
import { getDb } from "@/db/client";
import { hospitalVisits, type Medication, medications } from "@/db/schema";

export async function listMedications(catId: string, d1?: D1Database) {
  const db = getDb(d1);
  return db
    .select()
    .from(medications)
    .where(and(eq(medications.catId, catId), isNull(medications.deletedAt)))
    .orderBy(desc(medications.startDate));
}

/**
 * 通院記録一覧など、複数の通院記録に紐づく処方薬をまとめて取得する際に、
 * 訪問件数ぶんクエリを発行する N+1 を避けるための一括取得。猫をまたいで読める
 * （通院記録を参照できるかは呼び出し元で確かめる）。
 */
export async function listMedicationsByHospitalVisitIds(
  hospitalVisitIds: readonly string[],
  d1?: D1Database,
): Promise<Map<string, Medication[]>> {
  const db = getDb(d1);
  const rows = await Promise.all(
    chunkForBoundParameters([...new Set(hospitalVisitIds)]).map((ids) =>
      db
        .select({ hospitalVisitId: hospitalVisits.id, medication: medications })
        .from(medications)
        .innerJoin(
          hospitalVisits,
          and(
            eq(medications.hospitalVisitId, hospitalVisits.id),
            eq(medications.catId, hospitalVisits.catId),
          ),
        )
        .where(
          and(inArray(hospitalVisits.id, ids), isNull(medications.deletedAt)),
        )
        .orderBy(desc(medications.startDate)),
    ),
  );
  const byVisitId = new Map<string, Medication[]>();
  for (const { hospitalVisitId, medication } of rows.flat()) {
    const list = byVisitId.get(hospitalVisitId) ?? [];
    list.push(medication);
    byVisitId.set(hospitalVisitId, list);
  }
  return byVisitId;
}

export async function getMedicationById(id: string) {
  const db = getDb();
  const [medication] = await db
    .select()
    .from(medications)
    .where(and(eq(medications.id, id), isNull(medications.deletedAt)))
    .limit(1);
  return medication ?? null;
}

/** 猫の服薬予定を ID で 1 件読む。別の猫のもの・見つからなければ null */
export async function getMedicationForCat(
  catId: string,
  id: string,
  d1?: D1Database,
): Promise<Medication | null> {
  const [medication] = await getDb(d1)
    .select()
    .from(medications)
    .where(
      and(
        eq(medications.id, id),
        eq(medications.catId, catId),
        isNull(medications.deletedAt),
      ),
    )
    .limit(1);
  return medication ?? null;
}

/** 服薬予定の ID → 服薬予定（猫を参照できるかは呼び出し元で確かめる） */
export async function listMedicationsByIds(
  ids: readonly string[],
  d1?: D1Database,
): Promise<Map<string, Medication>> {
  const db = getDb(d1);
  const rows = await Promise.all(
    chunkForBoundParameters([...new Set(ids)]).map((chunk) =>
      db
        .select()
        .from(medications)
        .where(
          and(inArray(medications.id, chunk), isNull(medications.deletedAt)),
        ),
    ),
  );
  return new Map(rows.flat().map((medication) => [medication.id, medication]));
}

/** 猫の ID → 服薬予定（服薬歴のものも含む）。服用開始日の新しい順。服薬予定のない猫は含まない */
export async function listMedicationsByCatIds(
  catIds: readonly string[],
  d1?: D1Database,
): Promise<Map<string, Medication[]>> {
  const db = getDb(d1);
  const rows = await Promise.all(
    chunkForBoundParameters([...new Set(catIds)]).map((chunk) =>
      db
        .select()
        .from(medications)
        .where(
          and(inArray(medications.catId, chunk), isNull(medications.deletedAt)),
        )
        .orderBy(desc(medications.startDate), asc(medications.id)),
    ),
  );
  return Map.groupBy(rows.flat(), ({ catId }) => catId);
}
