import type { HighlightExpense } from "@/domain/highlights/sources";
import { combineDateTimeUtc } from "@/shared/datetime";

/** テスト用の、`date`（YYYY-MM-DD）の支出。画面から保存したときと同じく、時刻は 0 時にする */
export const expense = (
  date: string,
  amountYen: number,
  category: HighlightExpense["category"] = "food",
): HighlightExpense => ({
  spentAt: combineDateTimeUtc(date, "00:00"),
  amountYen,
  category,
});
