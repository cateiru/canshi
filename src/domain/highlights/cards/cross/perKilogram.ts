import {
  addDays,
  addMonths,
  compareLocalDate,
  diffDays,
  type LocalDate,
} from "@/domain/notifications/rules/localDate";
import { latestOf, recentMonths } from "../../calculations";
import type { HighlightContent } from "../../definition";
import { findMonthlyAverage } from "../../monthlyAmounts";
import type { MonthlyAverage } from "../../sources";
import type { Weight, WeightInput } from "../weight/weights";

/** 縦棒に並べる月の数 */
const CHART_MONTHS = 6;
/** その月の体重とみなす、月の終わりから測定までの日数 */
const WEIGHT_DAYS = 30;

/**
 * 体重 1kg あたりの、1 日の量（カロリー・飲んだ量）を伝えるカードの中身。`averages` には、量の月ごとの平均を渡す。
 *
 * 文には、縦棒のいちばん新しい月の値を書く。月のはじめで今月の記録が 5 日に満たないうちは、先月の値にする。
 * 今月と先月のどちらの値もないときと、最後の測定から 30 日を過ぎたときは null
 */
export function perKilogramContent(
  averages: readonly MonthlyAverage[],
  { days, latest }: WeightInput,
  today: LocalDate,
  format: (amount: number) => string,
  describe: (amount: string) => string,
): HighlightContent | null {
  if (diffDays(today, latest.day) > WEIGHT_DAYS) {
    return null;
  }
  const months = recentMonths(addDays(today, -1), CHART_MONTHS).map((month) => {
    const average = findMonthlyAverage(averages, month);
    const weight = findMonthlyWeight(days, month, today);
    return {
      month,
      result:
        average && weight
          ? {
              amount: average.average / (weight.grams / 1000),
              latestAt: latestOf([average.latestAt, weight.at]),
            }
          : null,
    };
  });
  const lastMonth = addMonths({ ...today, day: 1 }, -1);
  const current = months.findLast(
    ({ month, result }) => result && compareLocalDate(month, lastMonth) >= 0,
  )?.result;
  if (!current || Math.round(current.amount) === 0) {
    return null;
  }
  return {
    recordedAt: current.latestAt,
    text: describe(format(current.amount)),
    chart: {
      type: "column",
      columns: months.map(({ month, result }) => ({
        label: `${month.month}月`,
        value: result?.amount ?? null,
        valueText: result && format(result.amount),
        isEmphasized: result === current,
      })),
      average: null,
      note: null,
    },
  };
}

/** 月の終わり（今月は、きょう）の体重。それより前の 30 日以内に測っていなければ null。`days` は古い順に渡す */
function findMonthlyWeight(
  days: readonly Weight[],
  month: LocalDate,
  today: LocalDate,
): Weight | null {
  const lastDay = addDays(addMonths(month, 1), -1);
  const end = compareLocalDate(lastDay, today) < 0 ? lastDay : today;
  const weight = days.findLast(({ day }) => compareLocalDate(day, end) <= 0);
  return weight && diffDays(end, weight.day) <= WEIGHT_DAYS ? weight : null;
}
