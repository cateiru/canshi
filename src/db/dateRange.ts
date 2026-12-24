import { and, type SQL, sql } from "drizzle-orm";
import type { SQLiteColumn } from "drizzle-orm/sqlite-core";

/** グラフ・集計で読む期間。`until` の日時は含まない。null の側は絞らない */
export type DateRange = { from: Date | null; until: Date | null };

/** `column` の日時が期間に入っているか */
export function withinDateRange(
  column: SQLiteColumn | SQL,
  { from, until }: DateRange,
) {
  return and(
    from ? sql`${column} >= ${from.getTime() / 1000}` : undefined,
    until ? sql`${column} < ${until.getTime() / 1000}` : undefined,
  );
}
