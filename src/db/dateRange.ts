import { and, gte, lt } from "drizzle-orm";
import type { SQLiteColumn } from "drizzle-orm/sqlite-core";

/** グラフ・集計で読む期間。`until` の日時は含まない。null の側は絞らない */
export type DateRange = { from: Date | null; until: Date | null };

/** `column` の日時が期間に入っているか */
export function withinDateRange(
  column: SQLiteColumn,
  { from, until }: DateRange,
) {
  return and(
    from ? gte(column, from) : undefined,
    until ? lt(column, until) : undefined,
  );
}
