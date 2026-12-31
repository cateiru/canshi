import {
  sumExpenseAmounts,
  sumExpenseAmountsByCategory,
} from "@/domain/expenses/calculations";
import { EXPENSE_CATEGORY_LABEL, formatYen } from "@/domain/expenses/labels";
import {
  compareLocalDate,
  diffDays,
  getNaiveLocalDateParts,
  type LocalDate,
} from "@/domain/notifications/rules/localDate";
import {
  distinctDays,
  findSingleTop,
  isSameMonth,
  recentMonths,
} from "../../calculations";
import type { HighlightColumnChart } from "../../charts";
import { defineHighlightSet, type HighlightCard } from "../../definition";
import { usualDaysBetween, usualIntervalProgressChart } from "../../intervals";
import { formatCount } from "../../labels";
import type { HighlightExpense } from "../../sources";
import { averageAmount } from "../../weeklyAmounts";
import { type ExpenseInput, toExpenseInput } from "./expenses";

const JANUARY = 1;
const DECEMBER = 12;

/** 分類の順位と、月の平均を求める月の数 */
const TREND_MONTHS = 3;
/** 順位を伝えるのに要る、分類の数 */
const MIN_CATEGORIES = 2;
/** 順位に並べる分類の数 */
const RANKED_CATEGORY_COUNT = 3;

/** 1 年の合計を伝えるのに要る、支出のある月の数 */
const MIN_YEAR_MONTHS = 6;

/** 1 か月の支出 */
type MonthlyExpense = {
  /** 月のはじめの日 */
  month: LocalDate;
  expenses: readonly HighlightExpense[];
  totalYen: number;
};

/** この 3 か月で、支出がいちばん多い分類 */
const topCategory: HighlightCard<ExpenseInput> = {
  kind: "expenseTopCategory",
  group: "habit",
  recordTypes: ["expense"],
  evaluate({ expenses }, { today }) {
    // 同じ期間の分類どうしを比べるため、途中の今月も入れる
    const recent = groupByMonth(
      expenses,
      recentMonths(today, TREND_MONTHS),
    ).flatMap((month) => month.expenses);
    const totals = sumExpenseAmountsByCategory(recent);
    const top = findSingleTop(totals, ({ amountYen }) => amountYen);
    if (totals.length < MIN_CATEGORIES || !top) {
      return null;
    }
    return {
      recordedAt: recent[recent.length - 1].spentAt,
      text: `この${formatCount(TREND_MONTHS, "ヶ月")}は、「${EXPENSE_CATEGORY_LABEL[top.category]}」がいちばん多めです。`,
      chart: {
        type: "ranking",
        items: totals
          .slice(0, RANKED_CATEGORY_COUNT)
          .map(({ category, amountYen }) => ({
            label: EXPENSE_CATEGORY_LABEL[category],
            value: amountYen,
            valueText: formatYen(amountYen),
            isEmphasized: category === top.category,
          })),
      },
    };
  },
};

/** 1 か月の支出の平均 */
const monthAverage: HighlightCard<ExpenseInput> = {
  kind: "expenseMonthAverage",
  group: "habit",
  recordTypes: ["expense"],
  evaluate({ expenses, firstFullMonth }, { today }) {
    // 途中の今月を入れると、月のはじめに平均が急に下がるため、先月までの月で求める
    const months = groupByMonth(
      expenses,
      recentMonths(today, TREND_MONTHS + 1).slice(0, -1),
    );
    const latest = months[months.length - 1];
    if (
      compareLocalDate(months[0].month, firstFullMonth) < 0 ||
      months.some(({ totalYen }) => totalYen === 0)
    ) {
      return null;
    }
    return {
      recordedAt: latest.expenses[latest.expenses.length - 1].spentAt,
      text: `月の支出は、平均${formatYen(averageAmount(months.map(({ totalYen }) => totalYen)))}です。`,
      chart: monthlyChart(months, latest),
    };
  },
};

/** 1 年の合計。年末と、年が明けた 1 月に伝える */
const yearTotal: HighlightCard<ExpenseInput> = {
  kind: "expenseYearTotal",
  group: "habit",
  recordTypes: ["expense"],
  evaluate({ expenses }, { today }) {
    if (today.month !== DECEMBER && today.month !== JANUARY) {
      return null;
    }
    const isYearOver = today.month === JANUARY;
    const year = isYearOver ? today.year - 1 : today.year;
    const months = groupByMonth(
      expenses,
      recentMonths({ year, month: DECEMBER, day: 1 }, DECEMBER),
    );
    if (
      months.filter(({ totalYen }) => totalYen > 0).length < MIN_YEAR_MONTHS
    ) {
      return null;
    }
    const ofYear = months.flatMap((month) => month.expenses);
    const highestYen = Math.max(...months.map(({ totalYen }) => totalYen));
    const started = getNaiveLocalDateParts(expenses[0].spentAt);
    return {
      recordedAt: ofYear[ofYear.length - 1].spentAt,
      text: `${isYearOver ? `${year}年` : "ことし"}の合計は、${formatYen(sumExpenseAmounts(ofYear))}です。`,
      chart: monthlyChart(
        months,
        months.findLast(({ totalYen }) => totalYen === highestYen),
        // 支出の記録を始める前の月は、0 円とは言えない
        ({ month }) => compareLocalDate(month, { ...started, day: 1 }) >= 0,
      ),
    };
  },
};

/** 前回ごはんを買ってから、ふだんの間隔くらいたった */
const foodElapsed: HighlightCard<ExpenseInput> = {
  kind: "expenseFoodElapsed",
  group: "milestone",
  recordTypes: ["expense"],
  evaluate({ expenses }, { today }) {
    const purchases = expenses.filter(({ category }) => category === "food");
    const days = distinctDays(purchases.map(({ spentAt }) => spentAt));
    const usualDays = usualDaysBetween(days);
    if (usualDays === null) {
      return null;
    }
    const latest = days[days.length - 1];
    const elapsedDays = diffDays(today, latest);
    // ふだんの間隔の、前後 3 分の 1。割り算の誤差が出ないよう、3 倍して比べる
    if (elapsedDays * 3 < usualDays * 2 || elapsedDays * 3 > usualDays * 4) {
      return null;
    }
    return {
      recordedAt: purchases[purchases.length - 1].spentAt,
      text: `前回ごはんを買ってから、${formatCount(elapsedDays, "日")}たちました。`,
      chart: usualIntervalProgressChart(latest, elapsedDays, usualDays),
    };
  },
};

/** 支出のハイライトのうち、数か月の傾向と、ごはんを買う間隔を伝えるもの */
export const EXPENSE_TREND_HIGHLIGHTS = defineHighlightSet<ExpenseInput>(
  toExpenseInput,
  [topCategory, monthAverage, yearTotal, foodElapsed],
);

function groupByMonth(
  expenses: readonly HighlightExpense[],
  months: readonly LocalDate[],
): MonthlyExpense[] {
  return months.map((month) => {
    const ofMonth = expenses.filter(({ spentAt }) =>
      isSameMonth(getNaiveLocalDateParts(spentAt), month),
    );
    return {
      month,
      expenses: ofMonth,
      totalYen: sumExpenseAmounts(ofMonth),
    };
  });
}

/** 月ごとの合計の縦棒。`emphasized` の月に色を付け、`isRecorded` でない月は空ける */
function monthlyChart(
  months: readonly MonthlyExpense[],
  emphasized: MonthlyExpense | undefined,
  isRecorded: (month: MonthlyExpense) => boolean = () => true,
): HighlightColumnChart {
  return {
    type: "column",
    columns: months.map((item) => ({
      label: `${item.month.month}月`,
      value: isRecorded(item) ? item.totalYen : null,
      valueText: isRecorded(item) ? formatYen(item.totalYen) : null,
      isEmphasized: item === emphasized,
    })),
    average: null,
    note: null,
  };
}
