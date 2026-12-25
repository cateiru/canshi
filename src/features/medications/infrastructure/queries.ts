import { and, asc, desc, eq, inArray, isNull } from "drizzle-orm";
import { chunkForBoundParameters } from "@/db/batch";
import { getDb } from "@/db/client";
import { type Medication, medications } from "@/db/schema";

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
 * 訪問件数ぶんクエリを発行する N+1 を避けるための一括取得。
 */
export async function listMedicationsByHospitalVisitIds(
  catId: string,
  hospitalVisitIds: string[],
): Promise<Map<string, Medication[]>> {
  const byVisitId = new Map<string, Medication[]>();
  if (hospitalVisitIds.length === 0) {
    return byVisitId;
  }

  const db = getDb();
  const rows = await db
    .select()
    .from(medications)
    .where(
      and(
        eq(medications.catId, catId),
        inArray(medications.hospitalVisitId, hospitalVisitIds),
        isNull(medications.deletedAt),
      ),
    )
    .orderBy(desc(medications.startDate));

  for (const medication of rows) {
    if (medication.hospitalVisitId == null) {
      continue;
    }
    const list = byVisitId.get(medication.hospitalVisitId) ?? [];
    list.push(medication);
    byVisitId.set(medication.hospitalVisitId, list);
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
