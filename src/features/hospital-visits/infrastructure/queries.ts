import { and, asc, desc, eq, gte, inArray, isNull, lt, or } from "drizzle-orm";
import { chunkForBoundParameters } from "@/db/batch";
import { getDb } from "@/db/client";
import type { DateRange } from "@/db/dateRange";
import {
  countRecords,
  type RecordPageColumns,
  type RecordPageRequest,
  selectRecordPages,
  selectRecordsInRange,
} from "@/db/recordPages";
import {
  cats,
  expenseRecordHospitalVisits,
  expenseRecords,
  type HospitalVisit,
  hospitalVisits,
} from "@/db/schema";
import { accessibleCatIdsQuery } from "@/features/households/infrastructure/queries";
import { combineDateTimeUtc } from "@/features/shared/datetime";

export async function listHospitalVisits(catId: string) {
  const db = getDb();
  return db
    .select()
    .from(hospitalVisits)
    .where(
      and(eq(hospitalVisits.catId, catId), isNull(hospitalVisits.deletedAt)),
    )
    .orderBy(desc(hospitalVisits.visitedAt));
}

export async function getHospitalVisitById(id: string) {
  const db = getDb();
  const [hospitalVisit] = await db
    .select()
    .from(hospitalVisits)
    .where(and(eq(hospitalVisits.id, id), isNull(hospitalVisits.deletedAt)))
    .limit(1);
  return hospitalVisit ?? null;
}

/**
 * 通院記録 ID の一覧から、まとめて通院記録を取得する。
 * 他の記録一覧で関連する通院記録を表示するときに N+1 クエリにならないようにするためのもの。
 * ユーザーの家の猫の通院記録だけを返す
 */
export async function listHospitalVisitsByIds(
  userId: string,
  ids: readonly string[],
  d1?: D1Database,
): Promise<Map<string, HospitalVisit>> {
  const byId = new Map<string, HospitalVisit>();
  if (ids.length === 0) {
    return byId;
  }
  const db = getDb(d1);
  // `accessibleCatIdsQuery` の userId の分を 1 個予約する
  for (const chunk of chunkForBoundParameters([...new Set(ids)], 1)) {
    const rows = await db
      .select()
      .from(hospitalVisits)
      .where(
        and(
          inArray(hospitalVisits.id, chunk),
          isNull(hospitalVisits.deletedAt),
          inArray(hospitalVisits.catId, accessibleCatIdsQuery(db, userId)),
        ),
      );
    for (const row of rows) {
      byId.set(row.id, row);
    }
  }
  return byId;
}

/** 支出記録（病院代）に紐付ける候補として表示する通院記録 */
export type LinkableHospitalVisit = Pick<
  HospitalVisit,
  "id" | "catId" | "visitedAt" | "reason"
> & {
  catName: string;
  /** すでに病院代として紐付いている支出記録の ID。未紐付けなら null */
  expenseRecordId: string | null;
};

/**
 * 指定した日（`YYYY-MM-DD`）の、指定した家のすべての猫の通院記録を、受診日時の順に返す。
 * 支出記録で「病院」を選んだときに、同じ日の通院記録を紐付ける候補にする。
 * `expenseRecordId` を渡すと、その支出記録にすでに紐付いている通院記録も含める
 * （共有している病院代は受診日を変えても支出日を変えないため、日付がずれていることがある）
 */
export async function listHospitalVisitsOnDate(
  householdId: string,
  date: string,
  expenseRecordId?: string | null,
  d1?: D1Database,
): Promise<LinkableHospitalVisit[]> {
  const db = getDb(d1);
  const start = combineDateTimeUtc(date, "00:00");
  const end = new Date(start.getTime() + 24 * 60 * 60 * 1000);
  return db
    .select({
      id: hospitalVisits.id,
      catId: hospitalVisits.catId,
      visitedAt: hospitalVisits.visitedAt,
      reason: hospitalVisits.reason,
      catName: cats.name,
      expenseRecordId: expenseRecordHospitalVisits.expenseRecordId,
    })
    .from(hospitalVisits)
    .innerJoin(cats, eq(hospitalVisits.catId, cats.id))
    .leftJoin(
      expenseRecordHospitalVisits,
      eq(expenseRecordHospitalVisits.hospitalVisitId, hospitalVisits.id),
    )
    .where(
      and(
        eq(cats.householdId, householdId),
        isNull(hospitalVisits.deletedAt),
        or(
          and(
            gte(hospitalVisits.visitedAt, start),
            lt(hospitalVisits.visitedAt, end),
          ),
          expenseRecordId == null
            ? undefined
            : eq(expenseRecordHospitalVisits.expenseRecordId, expenseRecordId),
        ),
      ),
    )
    .orderBy(
      asc(hospitalVisits.visitedAt),
      asc(cats.createdAt),
      asc(hospitalVisits.id),
    );
}

/**
 * 猫の通院記録を ID で 1 件読み、病院代として紐付く支出記録の金額を添える。
 * 別の猫の記録・見つからなければ null
 */
export async function getHospitalVisitWithExpenseAmountForCat(
  catId: string,
  id: string,
  d1?: D1Database,
): Promise<{ visit: HospitalVisit; expenseAmountYen: number | null } | null> {
  const [row] = await getDb(d1)
    .select({
      visit: hospitalVisits,
      expenseAmountYen: expenseRecords.amountYen,
    })
    .from(hospitalVisits)
    .leftJoin(
      expenseRecordHospitalVisits,
      eq(expenseRecordHospitalVisits.hospitalVisitId, hospitalVisits.id),
    )
    .leftJoin(
      expenseRecords,
      and(
        eq(expenseRecords.id, expenseRecordHospitalVisits.expenseRecordId),
        isNull(expenseRecords.deletedAt),
      ),
    )
    .where(
      and(
        eq(hospitalVisits.id, id),
        eq(hospitalVisits.catId, catId),
        isNull(hospitalVisits.deletedAt),
      ),
    )
    .limit(1);
  return row ?? null;
}

const PAGE_COLUMNS: RecordPageColumns<typeof hospitalVisits> = {
  owner: ({ catId }) => catId,
  at: ({ visitedAt }) => visitedAt,
};

/**
 * 複数の猫の通院記録を、猫ごとに 1 ページずつ、新しい順に読む
 * （猫を参照できるかは呼び出し元で確かめる）
 */
export function listHospitalVisitPages(
  catIds: readonly string[],
  page: RecordPageRequest,
  d1?: D1Database,
) {
  return selectRecordPages(
    getDb(d1),
    hospitalVisits,
    catIds,
    page,
    PAGE_COLUMNS,
  );
}

/** 複数の猫の通院記録の件数 */
export function countHospitalVisits(
  catIds: readonly string[],
  d1?: D1Database,
): Promise<Map<string, number>> {
  return countRecords(getDb(d1), hospitalVisits, catIds, PAGE_COLUMNS);
}

/** 猫の ID → 期間内の通院記録の受診日時。古い順。記録のない猫は含まない */
export function listHospitalVisitTimes(
  catIds: readonly string[],
  range: DateRange,
  d1?: D1Database,
): Promise<Map<string, Pick<HospitalVisit, "visitedAt">[]>> {
  return selectRecordsInRange(
    getDb(d1),
    hospitalVisits,
    catIds,
    range,
    ["visitedAt"],
    PAGE_COLUMNS,
  );
}

/** 猫の通院記録を ID で 1 件読む。別の猫の記録・見つからなければ null */
export async function getHospitalVisitForCat(
  catId: string,
  id: string,
  d1?: D1Database,
): Promise<HospitalVisit | null> {
  return (
    (await getHospitalVisitWithExpenseAmountForCat(catId, id, d1))?.visit ??
    null
  );
}
