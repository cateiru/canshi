import {
  compareLocalDate,
  type LocalDate,
} from "@/domain/notifications/rules/localDate";
import { recentMonths } from "./calculations";
import type { HighlightColumnChart } from "./charts";
import { formatCount } from "./labels";
import { HIGHLIGHT_MONTHS } from "./sources";

/** 1 か月の回数 */
export type MonthlyCount = {
  /** 月のはじめの日 */
  month: LocalDate;
  count: number;
  /** 記録を始めた後の月か。始める前の月は、0 回とは言えない */
  isRecorded: boolean;
};

/** きょうの月までの 1 年の、月ごとの回数。`firstDay` には、記録を始めた日を渡す */
export function countByMonth(
  days: readonly LocalDate[],
  firstDay: LocalDate,
  today: LocalDate,
): MonthlyCount[] {
  return recentMonths(today, HIGHLIGHT_MONTHS).map((month) => ({
    month,
    count: days.filter((day) => isSameMonth(day, month)).length,
    isRecorded: compareLocalDate({ ...firstDay, day: 1 }, month) <= 0,
  }));
}

export function sumCounts(months: readonly MonthlyCount[]): number {
  return months.reduce((sum, { count }) => sum + count, 0);
}

/** 月ごとの回数の縦棒。`isEmphasized` の月に色を付ける */
export function monthlyCountChart(
  months: readonly MonthlyCount[],
  isEmphasized: (month: MonthlyCount) => boolean,
): HighlightColumnChart {
  return {
    type: "column",
    columns: months.map((item) => ({
      label: `${item.month.month}月`,
      value: item.isRecorded ? item.count : null,
      valueText: item.isRecorded ? formatCount(item.count, "回") : null,
      isEmphasized: isEmphasized(item),
    })),
    average: null,
    note: null,
  };
}

export function isSameMonth(a: LocalDate, b: LocalDate): boolean {
  return a.year === b.year && a.month === b.month;
}
