import type { HighlightWeightRecord } from "@/domain/highlights/sources";
import { combineDateTimeUtc } from "@/shared/datetime";

/** テスト用の、`date`（YYYY-MM-DD）の体重の記録。BCS のないものを、`values` で変える */
export const weightRecord = (
  date: string,
  catWeightKg: number,
  time = "19:00",
  values: Partial<HighlightWeightRecord> = {},
): HighlightWeightRecord => ({
  occurredAt: combineDateTimeUtc(date, time),
  catWeightKg,
  bcs: null,
  ...values,
});
