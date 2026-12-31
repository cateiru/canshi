import {
  hasFeedingEstimates,
  sumFeedingTotals,
} from "@/domain/feeding-records/calculations";
import {
  getNaiveLocalDateParts,
  localDateKey,
} from "@/domain/notifications/rules/localDate";
import { latestOf, type Period } from "../../calculations";
import { formatCount } from "../../labels";
import type {
  HighlightFeedingItem,
  HighlightFeedingRecord,
  HighlightSources,
} from "../../sources";
import {
  averageAmount,
  type DailyAmounts,
  recordedDaysOfWeek,
} from "../../weeklyAmounts";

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
  /** 飲んだ量（ml）。ml の商品がなければ null */
  intakeMl: number | null;
  /** 残した量（g）。g の商品がなければ null。残した ml は足さない */
  leftoverG: number | null;
  /** もとになった記録のうち、いちばん新しいものの日時 */
  latestAt: Date;
};

/** 日付（`localDateKey`）→ その日の合計。記録のない日と、基準量のない記録がある日は含まない */
export type FeedingDailyTotals = DailyAmounts<FeedingAmounts>;

/** 食べたものか。すべて残したものは食べていない。量がわからないものは、食べたとみなす */
export function isEaten({ estimatedIntakeG }: HighlightFeedingItem): boolean {
  return estimatedIntakeG !== 0;
}

/** 日付（`localDateKey`）→ その日の記録。基準量のない記録がある日は、日ごと除く */
export function groupKnownDays(
  records: readonly HighlightFeedingRecord[],
): Map<string, HighlightFeedingRecord[]> {
  const recordsByDay = Map.groupBy(records, ({ occurredAt }) =>
    localDateKey(getNaiveLocalDateParts(occurredAt)),
  );
  return new Map(
    [...recordsByDay].filter(([, ofDay]) =>
      hasFeedingEstimates(ofDay.flatMap(({ items }) => items)),
    ),
  );
}

export function toDailyTotals(
  records: readonly HighlightFeedingRecord[],
): FeedingDailyTotals {
  return new Map(
    [...groupKnownDays(records)].map(([day, ofDay]) => {
      const items = ofDay.flatMap((record) => record.items);
      const { totalKcal, totalIntakeG, totalIntakeMl } =
        sumFeedingTotals(items);
      const leftoversG = items
        .filter(({ amountUnit }) => amountUnit === "g")
        .map(({ leftoverAmount }) => leftoverAmount ?? 0);
      return [
        day,
        {
          kcal: totalKcal,
          intakeG: totalIntakeG,
          intakeMl: totalIntakeMl,
          leftoverG: leftoversG.length > 0 ? sum(leftoversG) : null,
          latestAt: latestOf(ofDay.map(({ occurredAt }) => occurredAt)),
        },
      ];
    }),
  );
}

/** 1 日のカロリー */
export type CalorieDay = Pick<FeedingAmounts, "kcal" | "latestAt">;

/** きょうと、きのうまでの `CALORIE_DAYS` 日間の、カロリーのわかる日 */
export function toDailyCalories({
  feedingRecords,
  earlierCalorieDays,
}: Pick<
  HighlightSources,
  "feedingRecords" | "earlierCalorieDays"
>): DailyAmounts<CalorieDay> {
  return new Map<string, CalorieDay>([
    ...earlierCalorieDays.map(({ date, ...day }) => [date, day] as const),
    ...toDailyTotals(feedingRecords),
  ]);
}

/**
 * 7 日間の、1 日あたりの平均。記録のない日を 0 として数えないよう、合計を求められた日の数で割る。
 * その日が 5 日に満たなければ null
 */
export function averageOfWeek(
  totals: FeedingDailyTotals,
  week: Period,
): FeedingAmounts | null {
  const days = recordedDaysOfWeek(totals, week);
  if (!days) {
    return null;
  }
  // g（ml）の商品を食べなかった日は 0 として数え、カロリーと同じ日数で割る
  const averageOf = (key: "intakeG" | "intakeMl" | "leftoverG") =>
    days.some((day) => day[key] !== null)
      ? averageAmount(days.map((day) => day[key] ?? 0))
      : null;
  return {
    kcal: averageAmount(days.map(({ kcal }) => kcal)),
    intakeG: averageOf("intakeG"),
    intakeMl: averageOf("intakeMl"),
    leftoverG: averageOf("leftoverG"),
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

function sum(values: readonly number[]): number {
  return values.reduce((total, value) => total + value, 0);
}
