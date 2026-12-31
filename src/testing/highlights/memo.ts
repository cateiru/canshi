import type { HighlightMemo } from "@/domain/highlights/sources";
import { combineDateTimeUtc } from "@/shared/datetime";

/** テスト用の、`date`（YYYY-MM-DD）の 21 時のメモ。日付を残さないメモでは、作成した日になる */
export const memo = (
  date: string,
  {
    time = "21:00",
    ...values
  }: Partial<HighlightMemo> & { time?: string } = {},
): HighlightMemo => ({
  at: combineDateTimeUtc(date, time),
  hasDate: true,
  content: "メモ",
  labelNames: [],
  ...values,
});
