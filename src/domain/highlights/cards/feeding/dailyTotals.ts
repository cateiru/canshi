import {
  type FeedingEstimateRecord,
  hasFeedingEstimates,
  sumFeedingTotals,
} from "@/domain/feeding-records/calculations";
import {
  getNaiveLocalDateParts,
  localDateKey,
} from "@/domain/notifications/rules/localDate";
import { daysInPeriod, type Period } from "../../calculations";
import { formatCount } from "../../labels";

/*
 * 日ごとの食べた量とカロリー。量やカロリーを使う、ごはんのどのカードでも使う。
 *
 * 基準量のない記録がある日は、その記録だけを除くと 1 日の合計が小さく見えるため、日ごと除く
 */

/** 食べた量とカロリー。1 日の合計か、期間の 1 日あたりの平均 */
export type FeedingAmounts = {
  kcal: number;
  /** 食べた量（g）。g の商品がなければ null。飲んだ量（ml）は足さない */
  intakeG: number | null;
  /** もとになった記録のうち、いちばん新しいものの日時 */
  latestAt: Date;
};

/** 日付（`localDateKey`）→ その日の合計。記録のない日と、基準量のない記録がある日は含まない */
export type FeedingDailyTotals = ReadonlyMap<string, FeedingAmounts>;

export function toDailyTotals(
  records: readonly FeedingEstimateRecord[],
): FeedingDailyTotals {
  const recordsByDay = Map.groupBy(records, ({ occurredAt }) =>
    localDateKey(getNaiveLocalDateParts(occurredAt)),
  );
  return new Map(
    [...recordsByDay].flatMap(([day, ofDay]) => {
      const items = ofDay.flatMap((record) => record.items);
      if (!hasFeedingEstimates(items)) {
        return [];
      }
      const { totalKcal, totalIntakeG } = sumFeedingTotals(items);
      return [
        [
          day,
          {
            kcal: totalKcal,
            intakeG: totalIntakeG,
            latestAt: latestOf(ofDay.map(({ occurredAt }) => occurredAt)),
          },
        ] as const,
      ];
    }),
  );
}

/** 7 日の平均を求めるのに要る、記録のある日の数 */
const MIN_RECORDED_DAYS = 5;

/**
 * 7 日間の、1 日あたりの平均。記録のない日を 0 として数えないよう、合計を求められた日の数で割る。
 * その日が 5 日に満たなければ、ふだんの量とは言えないため null。
 *
 * カードに出すのと同じ整数に丸めて返す。条件もこの値で比べ、文とグラフの数字から計算した割合と食い違わないようにする
 */
export function averageOfWeek(
  totals: FeedingDailyTotals,
  week: Period,
): FeedingAmounts | null {
  const days = daysInPeriod(week).flatMap(
    (day) => totals.get(localDateKey(day)) ?? [],
  );
  if (days.length < MIN_RECORDED_DAYS) {
    return null;
  }
  const average = (values: number[]) =>
    Math.round(values.reduce((sum, value) => sum + value, 0) / days.length);
  return {
    kcal: average(days.map(({ kcal }) => kcal)),
    // g の商品を食べなかった日は 0g として数え、カロリーと同じ日数で割る
    intakeG: days.some(({ intakeG }) => intakeG !== null)
      ? average(days.map(({ intakeG }) => intakeG ?? 0))
      : null,
    latestAt: latestOf(days.map(({ latestAt }) => latestAt)),
  };
}

/** 「食べた量は58g（前の7日は62g）」。どちらにも g の商品がなければ null */
export function intakeNote(
  { intakeG }: FeedingAmounts,
  baseLabel: string,
  { intakeG: baseG }: FeedingAmounts,
): string | null {
  return intakeG === null && baseG === null
    ? null
    : `食べた量は${formatGrams(intakeG)}（${baseLabel}は${formatGrams(baseG)}）`;
}

export function formatKcal(kcal: number): string {
  return formatCount(Math.round(kcal), "kcal");
}

export function formatGrams(grams: number | null): string {
  return formatCount(Math.round(grams ?? 0), "g");
}

function latestOf(dates: readonly Date[]): Date {
  return new Date(Math.max(...dates.map((date) => date.getTime())));
}
