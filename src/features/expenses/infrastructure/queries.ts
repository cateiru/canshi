import { and, asc, eq, gte, inArray, isNull, lt } from "drizzle-orm";
import { chunkForBoundParameters } from "@/db/batch";
import { getDb } from "@/db/client";
import {
  cats,
  type ExpenseRecord,
  expenseRecordCats,
  expenseRecordHospitalVisits,
  expenseRecords,
  hospitalVisits,
  householdMembers,
} from "@/db/schema";
import { combineDateTimeUtc } from "@/features/shared/datetime";

/**
 * 支出記録 ID ごとの紐付く猫 ID を取得する。一覧で N+1 クエリにならないよう、
 * まとめて引いてグループ化する
 */
export async function listCatIdsByExpenseRecords(
  expenseRecordIds: readonly string[],
  d1?: D1Database,
): Promise<Map<string, string[]>> {
  const grouped = new Map<string, string[]>();
  if (expenseRecordIds.length === 0) {
    return grouped;
  }
  const db = getDb(d1);
  for (const ids of chunkForBoundParameters(expenseRecordIds)) {
    const rows = await db
      .select({
        expenseRecordId: expenseRecordCats.expenseRecordId,
        catId: expenseRecordCats.catId,
      })
      .from(expenseRecordCats)
      .innerJoin(cats, eq(expenseRecordCats.catId, cats.id))
      .where(inArray(expenseRecordCats.expenseRecordId, ids))
      .orderBy(asc(cats.createdAt));
    for (const row of rows) {
      const list = grouped.get(row.expenseRecordId) ?? [];
      list.push(row.catId);
      grouped.set(row.expenseRecordId, list);
    }
  }
  return grouped;
}

/**
 * 支出記録 ID ごとの、病院代として紐付く通院記録 ID を受診日時の順に取得する。
 * 一覧で N+1 クエリにならないよう、まとめて引いてグループ化する
 */
export async function listHospitalVisitIdsByExpenseRecords(
  expenseRecordIds: readonly string[],
  d1?: D1Database,
): Promise<Map<string, string[]>> {
  const grouped = new Map<string, string[]>();
  if (expenseRecordIds.length === 0) {
    return grouped;
  }
  const db = getDb(d1);
  for (const ids of chunkForBoundParameters(expenseRecordIds)) {
    const rows = await db
      .select({
        expenseRecordId: expenseRecordHospitalVisits.expenseRecordId,
        hospitalVisitId: expenseRecordHospitalVisits.hospitalVisitId,
      })
      .from(expenseRecordHospitalVisits)
      .innerJoin(
        hospitalVisits,
        eq(expenseRecordHospitalVisits.hospitalVisitId, hospitalVisits.id),
      )
      .where(
        and(
          inArray(expenseRecordHospitalVisits.expenseRecordId, ids),
          isNull(hospitalVisits.deletedAt),
        ),
      )
      .orderBy(asc(hospitalVisits.visitedAt), asc(hospitalVisits.id));
    for (const row of rows) {
      const list = grouped.get(row.expenseRecordId) ?? [];
      list.push(row.hospitalVisitId);
      grouped.set(row.expenseRecordId, list);
    }
  }
  return grouped;
}

/**
 * ユーザーが所属する家の支出記録を ID で 1 件読む。所属していない家の支出記録は、存在しないものと
 * 同じく null を返す
 */
export async function getExpenseRecordForUser(
  userId: string,
  id: string,
  d1?: D1Database,
): Promise<ExpenseRecord | null> {
  const [row] = await getDb(d1)
    .select({ record: expenseRecords })
    .from(expenseRecords)
    .innerJoin(
      householdMembers,
      eq(expenseRecords.householdId, householdMembers.householdId),
    )
    .where(
      and(
        eq(expenseRecords.id, id),
        eq(householdMembers.userId, userId),
        isNull(expenseRecords.deletedAt),
      ),
    )
    .limit(1);
  return row?.record ?? null;
}

/**
 * 通院記録 ID ごとの病院代（支出記録）を取得する。複数の通院記録で 1 件の支出を
 * 共有している場合は、それぞれの通院記録 ID に同じ支出記録を対応させる。
 * 通院記録の一覧で N+1 クエリにならないよう、まとめて引く
 */
export async function listExpenseRecordsByHospitalVisitIds(
  hospitalVisitIds: readonly string[],
  d1?: D1Database,
): Promise<Map<string, ExpenseRecord>> {
  const db = getDb(d1);
  const rows = await Promise.all(
    chunkForBoundParameters([...new Set(hospitalVisitIds)]).map((ids) =>
      db
        .select({
          hospitalVisitId: expenseRecordHospitalVisits.hospitalVisitId,
          record: expenseRecords,
        })
        .from(expenseRecordHospitalVisits)
        .innerJoin(
          expenseRecords,
          eq(expenseRecordHospitalVisits.expenseRecordId, expenseRecords.id),
        )
        .where(
          and(
            inArray(expenseRecordHospitalVisits.hospitalVisitId, ids),
            isNull(expenseRecords.deletedAt),
          ),
        ),
    ),
  );
  return new Map(
    rows.flat().map((row) => [row.hospitalVisitId, row.record] as const),
  );
}

/**
 * 指定した家の、指定した日（`YYYY-MM-DD`）のカテゴリ「病院」の支出記録を返す。
 * 通院記録を作成するときに、同じ日の病院代と紐付けるかを確認するために使う
 */
export function listHospitalExpenseRecordsOnDate(
  householdId: string,
  date: string,
  d1?: D1Database,
): Promise<ExpenseRecord[]> {
  const start = combineDateTimeUtc(date, "00:00");
  const end = new Date(start.getTime() + 24 * 60 * 60 * 1000);
  return getDb(d1)
    .select()
    .from(expenseRecords)
    .where(
      and(
        eq(expenseRecords.householdId, householdId),
        eq(expenseRecords.category, "hospital"),
        isNull(expenseRecords.deletedAt),
        gte(expenseRecords.spentAt, start),
        lt(expenseRecords.spentAt, end),
      ),
    )
    .orderBy(asc(expenseRecords.createdAt), asc(expenseRecords.id));
}

/**
 * 猫が関連する猫に含まれる支出記録を ID で 1 件読み、紐付く猫・通院記録の ID を添える
 * （猫のタイムラインと同じく、その猫が関連する猫に含まれる支出の記録だけを読む）。
 * 見つからなければ null
 */
export async function getExpenseRecordForCat(
  catId: string,
  id: string,
  d1?: D1Database,
): Promise<{
  record: ExpenseRecord;
  catIds: string[];
  hospitalVisitIds: string[];
} | null> {
  const db = getDb(d1);
  const [row] = await db
    .select({ record: expenseRecords })
    .from(expenseRecords)
    .innerJoin(
      expenseRecordCats,
      eq(expenseRecordCats.expenseRecordId, expenseRecords.id),
    )
    .where(
      and(
        eq(expenseRecords.id, id),
        eq(expenseRecordCats.catId, catId),
        isNull(expenseRecords.deletedAt),
      ),
    )
    .limit(1);
  if (!row) return null;
  const [catRows, visitRows] = await Promise.all([
    db
      .select({ catId: expenseRecordCats.catId })
      .from(expenseRecordCats)
      .where(eq(expenseRecordCats.expenseRecordId, id)),
    db
      .select({ id: expenseRecordHospitalVisits.hospitalVisitId })
      .from(expenseRecordHospitalVisits)
      .where(eq(expenseRecordHospitalVisits.expenseRecordId, id)),
  ]);
  return {
    record: row.record,
    catIds: catRows.map((linked) => linked.catId),
    hospitalVisitIds: visitRows.map((visit) => visit.id),
  };
}
