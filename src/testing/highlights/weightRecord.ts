import type { HighlightWeightRecord } from "@/domain/highlights/sources";
import { combineDateTimeUtc } from "@/shared/datetime";

/** テスト用の、`date`（YYYY-MM-DD）の体重の記録 */
export const weightRecord = (
  date: string,
  catWeightKg: number,
  time = "19:00",
): HighlightWeightRecord => ({
  occurredAt: combineDateTimeUtc(date, time),
  catWeightKg,
});
