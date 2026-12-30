import { trimFloatError } from "@/domain/feeding-records/approximateAmounts";
import {
  compareLocalDate,
  localDateKey,
} from "@/domain/notifications/rules/localDate";
import { daysInPeriod, differenceRatio, type Period } from "./calculations";
import type { HighlightChartValue, HighlightColumnChart } from "./charts";
import { formatWeekday } from "./labels";

/*
 * 日ごとの量（カロリー・飲んだ量など）を、7 日ごとに平均して比べる計算とグラフ。毎日のように量を記録するものの、
 * どのカードでも使う
 */

export const DAYS_PER_WEEK = 7;

/** 7 日や 1 か月の平均を求めるのに要る、記録のある日の数 */
export const MIN_RECORDED_DAYS = 5;

/** 日付（`localDateKey`）→ その日の量。合計がわからない日は含まない */
export type DailyAmounts<Amounts> = ReadonlyMap<string, Amounts>;

/** 7 日間の、量のわかる日。古い順。5 日に満たなければ、ふだんの量とは言えないため null */
export function recordedDaysOfWeek<Amounts>(
  totals: DailyAmounts<Amounts>,
  week: Period,
): Amounts[] | null {
  const days = daysInPeriod(week).flatMap(
    (day) => totals.get(localDateKey(day)) ?? [],
  );
  return days.length < MIN_RECORDED_DAYS ? null : days;
}

/**
 * 1 日あたりの平均。カードに出すのと同じ整数に丸めて返す。条件もこの値で比べ、文とグラフの数字から
 * 計算した割合と食い違わないようにする
 */
export function averageAmount(values: readonly number[]): number {
  const total = values.reduce((sum, value) => sum + value, 0);
  return Math.round(trimFloatError(total / values.length));
}

/** `base` から `ratio` 以上の割合で増えた・減ったか。`base` が 0 なら、割合にできないため false */
export function isChangedBy(
  ratio: number,
  value: number,
  base: number,
): boolean {
  return Math.abs(differenceRatio(value, base) ?? 0) >= ratio;
}

/** 「16kcal少なめ」 */
export function describeDifference(
  value: number,
  base: number,
  format: (value: number) => string,
): string {
  return `${format(Math.abs(value - base))}${value < base ? "少なめ" : "多め"}`;
}

/**
 * 週ごとの平均が、同じ向きに変わり続けているか。`averages` は新しい週から順に渡す。
 * いちばん古い週からの変化が `minRatio` に満たなければ null
 */
export function findWeeklyTrend(
  averages: readonly number[],
  minRatio: number,
): "increasing" | "decreasing" | null {
  if (!isChangedBy(minRatio, averages[0], averages[averages.length - 1])) {
    return null;
  }
  // 新しい週から順に、1 つ前の週との差を並べる
  const changes = averages
    .slice(1)
    .map((average, index) => averages[index] - average);
  if (changes.every((change) => change > 0)) {
    return "increasing";
  }
  return changes.every((change) => change < 0) ? "decreasing" : null;
}

const WEEK_LABELS = ["今週", "先週", "2週前", "3週前"];

/** 週ごとの平均の縦棒。`averages` は新しい週から順に、4 週まで渡す */
export function weeklyTrendChart(
  averages: readonly number[],
  format: (value: number) => string,
): HighlightColumnChart {
  return {
    type: "column",
    columns: averages
      .map((average, index) => ({
        label: WEEK_LABELS[index],
        value: average,
        valueText: format(average),
        isEmphasized: index === 0,
      }))
      .reverse(),
    average: null,
    note: null,
  };
}

/** この 7 日と前の 7 日を比べる、2 本の横棒 */
export function weekComparisonBars(
  current: number,
  previous: number,
  format: (value: number) => string,
): HighlightChartValue[] {
  const bar = (label: string, value: number, isEmphasized: boolean) => ({
    label,
    value,
    valueText: format(value),
    isEmphasized,
  });
  return [bar("この7日", current, true), bar("前の7日", previous, false)];
}

/**
 * 7 日間の縦棒。量のわかるいちばん新しい日を強調し、`average` に点線を引く。
 * 量のわからない日は、0 と見分けられるよう null にする
 */
export function weekColumnChart<Key extends string>(
  totals: DailyAmounts<Readonly<Record<Key, number | null>>>,
  week: Period,
  key: Key,
  average: number,
  note: string | null,
): HighlightColumnChart {
  const days = daysInPeriod(week).map((day) => ({
    day,
    amounts: totals.get(localDateKey(day)),
  }));
  const latestDay = days.findLast(({ amounts }) => amounts)?.day;
  return {
    type: "column",
    columns: days.map(({ day, amounts }) => {
      const value = amounts ? (amounts[key] ?? 0) : null;
      return {
        label: formatWeekday(day),
        value,
        // 細い棒の上に置くため、単位は付けない（文に単位がある）
        valueText: value === null ? null : `${Math.round(value)}`,
        isEmphasized:
          latestDay !== undefined && compareLocalDate(day, latestDay) === 0,
      };
    }),
    average,
    note,
  };
}
