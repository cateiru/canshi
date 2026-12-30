import type { HighlightBrushingRecord } from "@/domain/highlights/sources";
import { combineDateTimeUtc } from "@/shared/datetime";

/** テスト用の、`date`（YYYY-MM-DD）の 20 時のブラッシングの記録。何も入力していないものを、`values` で変える */
export const brushingRecord = (
  date: string,
  values: Partial<HighlightBrushingRecord> = {},
): HighlightBrushingRecord => ({
  performedAt: combineDateTimeUtc(date, "20:00"),
  shedAmount: null,
  durationMinutes: null,
  hasMats: false,
  hasSkinIssue: false,
  ...values,
});
