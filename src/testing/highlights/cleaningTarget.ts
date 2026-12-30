import type { HighlightCleaningTarget } from "@/domain/highlights/sources";
import { combineDateTimeUtc } from "@/shared/datetime";

/**
 * テスト用の、`lastDate`（YYYY-MM-DD。記録がなければ null）の 20 時に掃除した対象。ずっと前に追加した、3 日ごとの
 * 対象を、`values` で変える
 */
export const cleaningTarget = (
  name: string,
  lastDate: string | null,
  values: Partial<HighlightCleaningTarget> = {},
): HighlightCleaningTarget => ({
  id: name,
  name,
  frequencyValue: 3,
  frequencyUnit: "days",
  createdAt: combineDateTimeUtc("2025-01-01", "12:00"),
  lastPerformedAt: lastDate ? combineDateTimeUtc(lastDate, "20:00") : null,
  performedAts: [],
  ...values,
});
