import { EXPENSE_CATEGORIES } from "@/db/schema";
import { sumExpenseAmounts } from "@/domain/expenses/calculations";
import { EXPENSE_CATEGORY_LABEL, formatYen } from "@/domain/expenses/labels";
import {
  addMonths,
  compareLocalDate,
  getNaiveLocalDateParts,
  type LocalDate,
} from "@/domain/notifications/rules/localDate";
import { isChangedBy, isSameMonth } from "../../calculations";
import type { HighlightComparisonChart } from "../../charts";
import { defineHighlightSet, type HighlightCard } from "../../definition";
import type { HighlightExpense } from "../../sources";
import { describeDifference } from "../../weeklyAmounts";
import { type ExpenseInput, toExpenseInput } from "./expenses";

/** 先月との違いを伝えるのに要る、差の割合 */
const MIN_MONTH_CHANGE = 0.1;
const MONTHS_PER_YEAR = 12;

/** 先月の同じ日までとの違い */
const monthDifference: HighlightCard<ExpenseInput> = {
  kind: "expenseMonthDifference",
  group: "difference",
  recordTypes: ["expense"],
  evaluate(input, { today }) {
    const comparison = compareWithMonth(input, today, 1);
    if (!comparison) {
      return null;
    }
    const { current, base, month, latestAt } = comparison;
    const currentYen = sumExpenseAmounts(current);
    const baseYen = sumExpenseAmounts(base);
    if (!isChangedBy(MIN_MONTH_CHANGE, currentYen, baseYen)) {
      return null;
    }
    return {
      recordedAt: latestAt,
      text: `今月は、先月の同じ日までより${describeDifference(currentYen, baseYen, formatYen)}です。`,
      chart: comparisonChart(
        [`${today.month}月`, currentYen],
        [`${month.month}月`, baseYen],
        null,
      ),
    };
  },
};

/** 1 年前の同じ月との違い */
const yearAgoDifference: HighlightCard<ExpenseInput> = {
  kind: "expenseYearAgoDifference",
  group: "difference",
  recordTypes: ["expense"],
  evaluate(input, { today }) {
    const comparison = compareWithMonth(input, today, MONTHS_PER_YEAR);
    if (!comparison) {
      return null;
    }
    const { current, base, month, latestAt } = comparison;
    const currentYen = sumExpenseAmounts(current);
    const baseYen = sumExpenseAmounts(base);
    if (currentYen === baseYen) {
      return null;
    }
    return {
      recordedAt: latestAt,
      text: `今月は、去年の${month.month}月より${describeDifference(currentYen, baseYen, formatYen)}です。`,
      chart: comparisonChart(
        ["ことし", currentYen],
        ["去年", baseYen],
        describePeriod(today),
      ),
    };
  },
};

/** 先月との差が、いちばん大きい分類 */
const categoryDifference: HighlightCard<ExpenseInput> = {
  kind: "expenseCategoryDifference",
  group: "difference",
  recordTypes: ["expense"],
  evaluate(input, { today }) {
    const comparison = compareWithMonth(input, today, 1);
    if (!comparison) {
      return null;
    }
    const { current, base, month, latestAt } = comparison;
    const [largest] = EXPENSE_CATEGORIES.map((category) => {
      const sumOf = (expenses: readonly HighlightExpense[]) =>
        sumExpenseAmounts(
          expenses.filter((expense) => expense.category === category),
        );
      const currentYen = sumOf(current);
      const baseYen = sumOf(base);
      return {
        category,
        currentYen,
        baseYen,
        differenceYen: Math.abs(currentYen - baseYen),
      };
    }).toSorted((a, b) => b.differenceYen - a.differenceYen);
    const { category, currentYen, baseYen, differenceYen } = largest;
    if (differenceYen === 0) {
      return null;
    }
    return {
      recordedAt: latestAt,
      // 変わった分類が 1 つだけなら、合計の比較も同じ金額になる
      hides:
        currentYen - baseYen ===
        sumExpenseAmounts(current) - sumExpenseAmounts(base)
          ? [{ kind: "expenseMonthDifference" }]
          : undefined,
      text: `「${EXPENSE_CATEGORY_LABEL[category]}」の支出が、先月より${formatYen(differenceYen)}${currentYen > baseYen ? "増えました" : "減りました"}。`,
      chart: comparisonChart(
        [`${today.month}月`, currentYen],
        [`${month.month}月`, baseYen],
        describePeriod(today),
      ),
    };
  },
};

/** 支出のハイライトのうち、今月の支出を、先月や 1 年前の同じ月と比べるもの */
export const EXPENSE_COMPARISON_HIGHLIGHTS = defineHighlightSet<ExpenseInput>(
  toExpenseInput,
  [monthDifference, yearAgoDifference, categoryDifference],
);

/**
 * 今月の支出と、`monthsAgo` か月前の支出を、月のはじめからきょうと同じ日までで取り出す。月の途中で、先月の 1 か月分と
 * 比べると、必ず少なく見えるため。どちらかに支出がないときと、支出の記録を始めた月と比べることになるときは null
 */
function compareWithMonth(
  { expenses, firstFullMonth }: ExpenseInput,
  today: LocalDate,
  monthsAgo: number,
) {
  const month = addMonths({ ...today, day: 1 }, -monthsAgo);
  // きょうと同じ日のない短い月では、月の終わりまでになる
  const [current, base] = [today, month].map((target) =>
    expenses.filter(({ spentAt }) => {
      const day = getNaiveLocalDateParts(spentAt);
      return isSameMonth(day, target) && day.day <= today.day;
    }),
  );
  const latest = current.at(-1);
  if (
    !latest ||
    base.length === 0 ||
    compareLocalDate(month, firstFullMonth) < 0
  ) {
    return null;
  }
  return { current, base, month, latestAt: latest.spentAt };
}

/** 文では「先月より」としか書かないときに添える、比べた期間 */
function describePeriod(today: LocalDate): string {
  return `${today.day}日までの支出を比べています`;
}

function comparisonChart(
  [currentLabel, currentYen]: [string, number],
  [baseLabel, baseYen]: [string, number],
  note: string | null,
): HighlightComparisonChart {
  const bar = (label: string, value: number, isEmphasized: boolean) => ({
    label,
    value,
    valueText: formatYen(value),
    isEmphasized,
  });
  return {
    type: "comparison",
    groups: [
      {
        title: null,
        bars: [
          bar(currentLabel, currentYen, true),
          bar(baseLabel, baseYen, false),
        ],
      },
    ],
    note,
  };
}
