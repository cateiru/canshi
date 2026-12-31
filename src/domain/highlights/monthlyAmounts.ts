import {
  addDays,
  type LocalDate,
  localDateKey,
} from "@/domain/notifications/rules/localDate";
import { findSingleTop, recentMonths } from "./calculations";
import type { HighlightContent } from "./definition";
import { HIGHLIGHT_MONTHS, type MonthlyAverage } from "./sources";
import { MIN_RECORDED_DAYS } from "./weeklyAmounts";

/** 月を比べるのに要る、記録のある月の数 */
const MIN_RECORDED_MONTHS = 6;

/**
 * `month` の月の平均。7 日の平均と同じく、数日だけの記録を、その月のふだんの量とは言わないため、記録のある日が
 * 5 日に満たなければ null
 */
export function findMonthlyAverage(
  averages: readonly MonthlyAverage[],
  month: LocalDate,
): MonthlyAverage | null {
  const key = localDateKey(month).slice(0, 7);
  return (
    averages.find(
      (average) =>
        average.month === key && average.dayCount >= MIN_RECORDED_DAYS,
    ) ?? null
  );
}

/**
 * この 1 年で、1 日あたりの平均がいちばん多かった月を伝えるカードの中身。きのうの月までの 1 年を縦棒に並べる。
 * 記録のある月が 6 か月に満たないときと、いちばん多い月が 1 つに決まらないときは null。
 * `describe` には「8月」のような月の名前を渡す
 */
export function topMonthContent(
  averages: readonly MonthlyAverage[],
  today: LocalDate,
  format: (average: number) => string,
  describe: (month: string) => string,
): HighlightContent | null {
  const months = recentMonths(addDays(today, -1), HIGHLIGHT_MONTHS).map(
    (month) => ({
      label: `${month.month}月`,
      record: findMonthlyAverage(averages, month),
    }),
  );
  const records = months.flatMap(({ record }) => record ?? []);
  if (records.length < MIN_RECORDED_MONTHS) {
    return null;
  }
  const top = findSingleTop(records, ({ average }) => Math.round(average));
  if (!top) {
    return null;
  }
  return {
    recordedAt: records[records.length - 1].latestAt,
    text: describe(`${Number(top.month.slice(5))}月`),
    chart: {
      type: "column",
      columns: months.map(({ label, record }) => ({
        label,
        value: record?.average ?? null,
        valueText: record && format(record.average),
        isEmphasized: record === top,
      })),
      average: null,
      note: null,
    },
  };
}
