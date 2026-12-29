import { and, asc, eq, inArray, isNotNull, isNull, sql } from "drizzle-orm";
import { chunkForBoundParameters } from "@/db/batch";
import { getDb } from "@/db/client";
import {
  catIdsTable,
  countRecords,
  type RecordPageColumns,
  type RecordPageRequest,
  selectRecordPages,
} from "@/db/recordPages";
import {
  recordChangeLogs,
  type Symptom,
  type SymptomStatus,
  symptoms,
} from "@/db/schema";
import type { SymptomStatusChange } from "@/domain/symptoms/statusChange";

/** 猫の症状の記録を ID で 1 件読む。別の猫の記録・見つからなければ null */
export async function getSymptomForCat(
  catId: string,
  id: string,
  d1: D1Database,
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
  d1: D1Database,
) {
  return selectRecordPages(getDb(d1), symptoms, catIds, page, PAGE_COLUMNS);
}

/** 複数の猫の症状の記録の件数 */
export function countSymptoms(
  catIds: readonly string[],
  d1: D1Database,
): Promise<Map<string, number>> {
  return countRecords(getDb(d1), symptoms, catIds, PAGE_COLUMNS);
}

/**
 * 症状の記録を ID でまとめて読む。削除した記録は含まない。
 * ID は、参照できることを確かめた記録（薬・通院）が持つものだけを渡すこと
 */
export async function listSymptomsByIds(
  ids: readonly string[],
  d1: D1Database,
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

/**
 * 複数の猫の、削除していない症状の状態の変化を、古い順に読む文。ほかの読み取りと一緒に、1 回の `db.batch` で
 * 読むときに使う（猫を参照できるかは呼び出し元で確かめる）
 */
export function symptomStatusChangesQuery(
  db: ReturnType<typeof getDb>,
  catIds: readonly string[],
) {
  return (
    db
      .select({
        catId: symptoms.catId,
        symptomId: recordChangeLogs.recordId,
        // 状態の変わらない保存の履歴（NULL）は、下の条件で除いている
        status: sql<SymptomStatus>`${recordChangeLogs.symptomStatus}`,
        action: recordChangeLogs.action,
        changedAt: recordChangeLogs.createdAt,
      })
      .from(symptoms)
      .innerJoin(
        recordChangeLogs,
        and(
          eq(recordChangeLogs.recordType, "symptom"),
          eq(recordChangeLogs.recordId, symptoms.id),
          isNotNull(recordChangeLogs.symptomStatus),
        ),
      )
      .where(
        and(
          inArray(
            symptoms.catId,
            sql`(SELECT cat_ids.value FROM ${catIdsTable(catIds)})`,
          ),
          isNull(symptoms.deletedAt),
        ),
      )
      // 同じ秒の変化は保存した順にする（`id` は UUID のため順番を表さない）
      .orderBy(asc(recordChangeLogs.createdAt), sql`${recordChangeLogs}.rowid`)
  );
}

/**
 * 症状の ID → 状態の変化（古い順）。猫を参照できるかは呼び出し元で確かめる。
 * 状態を残し始める前（`0088` より前）からあり、その後に状態が変わっていない症状は、キーを含めない
 */
export async function listSymptomStatusChanges(
  catIds: readonly string[],
  d1: D1Database,
): Promise<Map<string, SymptomStatusChange[]>> {
  const changes = new Map<string, SymptomStatusChange[]>();
  for (const row of await symptomStatusChangesQuery(getDb(d1), catIds)) {
    const ofSymptom = changes.get(row.symptomId) ?? [];
    ofSymptom.push({
      status: row.status,
      isInitial: row.action === "create",
      changedAt: row.changedAt,
    });
    changes.set(row.symptomId, ofSymptom);
  }
  return changes;
}
