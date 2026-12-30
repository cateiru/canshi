import {
  compareLocalDate,
  getNaiveLocalDateParts,
  type LocalDate,
} from "@/domain/notifications/rules/localDate";
import { distinctDays, isSameMonth, recentMonths } from "./calculations";
import type { HighlightColumnChart } from "./charts";
import type { HighlightContent } from "./definition";
import { formatCount } from "./labels";
import { HIGHLIGHT_MONTHS } from "./sources";

/** 「ことしは」「この1年で」と伝えるのに要る回数 */
const MIN_YEAR_COUNT = 2;
const DECEMBER = 12;

/** 1 か月の回数 */
export type MonthlyCount = {
  /** 月のはじめの日 */
  month: LocalDate;
  count: number;
  /** 記録できた月か。記録を始める前の月と、まだ来ていない月は、0 回とは言えない */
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

/** ことしの 1 月から 12 月までの、月ごとの回数 */
function countByMonthOfYear(
  days: readonly LocalDate[],
  today: LocalDate,
): MonthlyCount[] {
  return recentMonths({ ...today, month: DECEMBER }, DECEMBER).map((month) => ({
    month,
    count: days.filter((day) => isSameMonth(day, month)).length,
    isRecorded: compareLocalDate(month, today) <= 0,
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

/**
 * 「ことしは3回シャンプーしました」と、1 月から 12 月までの縦棒。最後の月に色を付ける。2 回に満たなければ null。
 * `days` は古い順に渡し、1 日に何度も数えるなら、同じ日を並べる
 */
export function yearCountContent(
  days: readonly LocalDate[],
  today: LocalDate,
  action: string,
): Pick<HighlightContent, "text" | "chart"> | null {
  const months = countByMonthOfYear(days, today);
  const count = sumCounts(months);
  return count >= MIN_YEAR_COUNT
    ? {
        text: `ことしは${formatCount(count, "回")}${action}。`,
        chart: monthlyCountChart(months, ({ month }) =>
          isSameMonth(month, days[days.length - 1]),
        ),
      }
    : null;
}

/** この 1 年でくり返したこと */
export type Repeat = {
  name: string;
  /** この 1 年の回数 */
  count: number;
  latestAt: Date;
  /** きょうの月までの 1 年の縦棒。最後の月に色を付ける */
  chart: HighlightColumnChart;
};

/**
 * この 1 年に 2 回以上あったことを、名前ごとにまとめ、回数の多い順に並べる。同じ回数なら、最近あったものを先にする。
 * `records` は古い順に渡す。1 日に何度も記録しても、くり返したとはみなさない
 */
export function listRepeats(
  records: readonly { name: string; at: Date }[],
  today: LocalDate,
): Repeat[] {
  if (records.length === 0) {
    return [];
  }
  const firstDay = getNaiveLocalDateParts(records[0].at);
  return [...Map.groupBy(records, ({ name }) => name)]
    .map(([name, same]) => {
      const ats = same.map(({ at }) => at);
      const latestAt = ats[ats.length - 1];
      const months = countByMonth(distinctDays(ats), firstDay, today);
      return {
        name,
        count: sumCounts(months),
        latestAt,
        chart: monthlyCountChart(months, ({ month }) =>
          isSameMonth(month, getNaiveLocalDateParts(latestAt)),
        ),
      };
    })
    .filter(({ count }) => count >= MIN_YEAR_COUNT)
    .sort(
      (a, b) =>
        b.count - a.count || b.latestAt.getTime() - a.latestAt.getTime(),
    );
}
