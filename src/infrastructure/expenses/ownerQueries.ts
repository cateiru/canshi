import { and, eq, sql } from "drizzle-orm";
import { getDb } from "@/db/client";
import type { DateRange } from "@/db/dateRange";
import {
  belongsTo,
  catIdsTable,
  countRecords,
  type RecordPageColumns,
  type RecordPageRequest,
  selectRecordPages,
} from "@/db/recordPages";
import {
  cats,
  type ExpenseCategory,
  expenseRecordCats,
  expenseRecords,
} from "@/db/schema";
import type { YearMonth } from "@/shared/yearMonth";

/*
 * 支出の一覧・集計を、家ごと・猫ごとにまとめて読む（家・猫を参照できるかは呼び出し元で確かめる）
 */

/** 支出を何ごとに読むか。`cat` は、関連する猫にその猫を含む支出 */
export type ExpenseOwner = "household" | "cat";

type ExpenseColumns = RecordPageColumns<typeof expenseRecords>;

const spentAt: ExpenseColumns["at"] = (table) => table.spentAt;

export const EXPENSE_COLUMNS: Record<ExpenseOwner, ExpenseColumns> = {
  household: { owner: ({ householdId }) => householdId, at: spentAt },
  cat: {
    // 支出は家に属するため、猫が紐付いていても、猫の家の支出だけを読む
    owner: ({ id, householdId }, catId) =>
      and(
        sql`${householdId} = (SELECT ${cats.householdId} FROM ${cats} WHERE ${cats.id} = ${catId})`,
        // `IN` にして猫の紐付けを並べると、支出 1 件ごとに、猫の紐付けをすべて読み直す（読む行が件数の 2 乗になる）
        sql`EXISTS (SELECT 1 FROM ${expenseRecordCats} WHERE ${and(
          eq(expenseRecordCats.expenseRecordId, id),
          eq(expenseRecordCats.catId, catId),
        )})`,
      ) ?? sql`0`,
    at: spentAt,
  },
};

/** 支出を、家（猫）ごとに 1 ページずつ、支出日の新しい順に読む */
export function listExpensePages(
  owner: ExpenseOwner,
  ownerIds: readonly string[],
  page: RecordPageRequest,
  d1: D1Database,
) {
  return selectRecordPages(
    getDb(d1),
    expenseRecords,
    ownerIds,
    page,
    EXPENSE_COLUMNS[owner],
  );
}

/** 家（猫）ごとの、期間内の支出の件数 */
export function countExpenses(
  owner: ExpenseOwner,
  ownerIds: readonly string[],
  range: DateRange | undefined,
  d1: D1Database,
): Promise<Map<string, number>> {
  return countRecords(
    getDb(d1),
    expenseRecords,
    ownerIds,
    EXPENSE_COLUMNS[owner],
    range,
  );
}

/** ある月の、あるカテゴリの支出の合計 */
export type MonthlyExpenseTotal = YearMonth & {
  category: ExpenseCategory;
  amountYen: number;
  count: number;
};

/** 家（猫）の ID → 期間内の支出の、月・カテゴリごとの合計。古い月の順。支出のない月・カテゴリは含まない */
export async function listMonthlyExpenseTotals(
  owner: ExpenseOwner,
  ownerIds: readonly string[],
  range: DateRange,
  d1: D1Database,
): Promise<Map<string, MonthlyExpenseTotal[]>> {
  const ownerId = sql<string>`cat_ids.value`;
  // spentAt は入力した日付をそのまま UTC として保存した値なので、UTC の年月が入力した年月になる
  const ym = sql<string>`strftime('%Y-%m', ${expenseRecords.spentAt}, 'unixepoch')`;
  const rows = await getDb(d1)
    .select({
      ownerId,
      ym,
      category: expenseRecords.category,
      amountYen: sql<number>`SUM(${expenseRecords.amountYen})`,
      count: sql<number>`COUNT(*)`,
    })
    .from(catIdsTable(ownerIds))
    .innerJoin(
      expenseRecords,
      belongsTo(expenseRecords, EXPENSE_COLUMNS[owner], range),
    )
    .groupBy(ownerId, ym, expenseRecords.category)
    .orderBy(ym);
  const totals = new Map<string, MonthlyExpenseTotal[]>();
  for (const { ownerId, ym, ...total } of rows) {
    const [year, month] = ym.split("-").map(Number);
    const ofOwner = totals.get(ownerId) ?? [];
    ofOwner.push({ year, month, ...total });
    totals.set(ownerId, ofOwner);
  }
  return totals;
}
