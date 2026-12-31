import {
  addMonths,
  getNaiveLocalDateParts,
  type LocalDate,
} from "@/domain/notifications/rules/localDate";
import type { HighlightExpense, HighlightSources } from "../../sources";

/*
 * 支出のカードで共通に使う、記録の整え方
 */

export type ExpenseInput = {
  /** 支出。古い順で、1 件以上ある。0 円のものは、支出があったとは言えないため含まない */
  expenses: readonly HighlightExpense[];
  /**
   * 1 か月分の支出がそろっている、いちばん古い月のはじめの日。支出の記録を月の途中で始めたときは、その次の月。
   * これより前の月と比べると、記録していない分だけ、支出が増えたように見えてしまう
   */
  firstFullMonth: LocalDate;
};

/** 支出がなければ null */
export function toExpenseInput({
  expenses: records,
}: Pick<HighlightSources, "expenses">): ExpenseInput | null {
  const expenses = records.filter(({ amountYen }) => amountYen > 0);
  if (expenses.length === 0) {
    return null;
  }
  const firstDay = getNaiveLocalDateParts(expenses[0].spentAt);
  return {
    expenses,
    firstFullMonth:
      firstDay.day === 1 ? firstDay : addMonths({ ...firstDay, day: 1 }, 1),
  };
}
