import type {
  HighlightFeedingItem,
  HighlightFeedingRecord,
} from "@/domain/highlights/sources";
import {
  addDays,
  localDateKey,
  parseDateOnly,
} from "@/domain/notifications/rules/localDate";
import { combineDateTimeUtc } from "@/shared/datetime";

/** テスト用の、ごはんの明細。残さずに 60g（220kcal）食べたものを、`values` で変える */
export const feedingItem = (
  values: Partial<HighlightFeedingItem> = {},
): HighlightFeedingItem => ({
  amountUnit: "g",
  estimatedIntakeG: 60,
  estimatedKcal: 220,
  leftoverAmount: 0,
  foodProductName: "ドライフード チキン味",
  textureType: "dry",
  nutritionType: "complete",
  ...values,
});

/** 基準量がなく、量もカロリーもわからない明細 */
export const UNKNOWN_FEEDING_ITEM = feedingItem({
  estimatedIntakeG: null,
  estimatedKcal: null,
  leftoverAmount: null,
});

/** `today` の `daysAgo` 日前の、`time`（HH:MM）のごはんの記録 */
export const feedingRecord = (
  today: string,
  daysAgo: number,
  items: HighlightFeedingItem[],
  time = "19:00",
): HighlightFeedingRecord => ({
  occurredAt: combineDateTimeUtc(
    localDateKey(addDays(parseDateOnly(today), -daysAgo)),
    time,
  ),
  items,
});
