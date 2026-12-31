import {
  FEEDING_RECORD_DAYS,
  type HighlightSources,
} from "@/domain/highlights/sources";
import {
  addDays,
  localDateKey,
  parseDateOnly,
} from "@/domain/notifications/rules/localDate";
import { combineDateTimeUtc } from "@/shared/datetime";
import { feedingItem, feedingRecord } from "./feedingRecord";

/**
 * テスト用の、日ごとのカロリー。`days` には、`today` の何日前かと、その日の 19 時に食べたカロリーを渡す。
 * 本番の読み取りと同じく、新しい日は記録、古い日は日ごとの合計にする
 */
export function calorieSources(
  today: string,
  days: readonly (readonly [daysAgo: number, kcal: number])[],
): Pick<HighlightSources, "feedingRecords" | "earlierCalorieDays"> {
  const isRecent = ([daysAgo]: readonly [number, number]) =>
    daysAgo < FEEDING_RECORD_DAYS;
  return {
    feedingRecords: days
      .filter(isRecent)
      .map(([daysAgo, estimatedKcal]) =>
        feedingRecord(today, daysAgo, [feedingItem({ estimatedKcal })]),
      ),
    earlierCalorieDays: days
      .filter((day) => !isRecent(day))
      .map(([daysAgo, kcal]) => {
        const date = localDateKey(addDays(parseDateOnly(today), -daysAgo));
        return { date, kcal, latestAt: combineDateTimeUtc(date, "19:00") };
      }),
  };
}

/** `from` 日前からさかのぼる `count` 日を、同じカロリーにする */
export const sameCalories = (
  from: number,
  count: number,
  kcal: number,
): [daysAgo: number, kcal: number][] =>
  Array.from({ length: count }, (_, index) => [from + index, kcal]);
