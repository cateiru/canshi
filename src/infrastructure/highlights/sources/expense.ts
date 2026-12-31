import { groupByOwner, recordsInRangeQuery } from "@/db/recordPages";
import { expenseRecords } from "@/db/schema";
import { recentMonths } from "@/domain/highlights/calculations";
import { EXPENSE_RECORD_MONTHS } from "@/domain/highlights/sources";
import {
  getNaiveLocalDateParts,
  localDateToUtcMidnight,
} from "@/domain/notifications/rules/localDate";
import { EXPENSE_COLUMNS } from "@/infrastructure/expenses/ownerQueries";
import { type HighlightSourceContext, highlightSource } from "../source";

/** 1 年前の同じ月の、前の月からの支出。古い順で、支出の画面の猫ごとの一覧（`Cat.expenses`）と同じものを読む */
export function expenses({ db, catIds, now, until }: HighlightSourceContext) {
  const [firstMonth] = recentMonths(
    getNaiveLocalDateParts(now),
    EXPENSE_RECORD_MONTHS,
  );
  return highlightSource(
    recordsInRangeQuery(
      db,
      expenseRecords,
      catIds,
      { from: localDateToUtcMidnight(firstMonth), until },
      ["spentAt", "amountYen", "category"],
      EXPENSE_COLUMNS.cat,
    ),
    (rows) => {
      const expensesByCat = groupByOwner(rows);
      return (catId) => expensesByCat.get(catId) ?? [];
    },
  );
}
