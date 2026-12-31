import { count, eq, max, type SQLWrapper, sql } from "drizzle-orm";
import type {
  SQLiteColumn,
  SubqueryWithSelection,
} from "drizzle-orm/sqlite-core";
import type { DateRange } from "@/db/dateRange";
import { groupByOwner } from "@/db/recordPages";
import { recentMonths } from "@/domain/highlights/calculations";
import {
  HIGHLIGHT_MONTHS,
  type MonthlyAverage,
} from "@/domain/highlights/sources";
import {
  getNaiveLocalDateParts,
  localDateToUtcMidnight,
} from "@/domain/notifications/rules/localDate";
import {
  type HighlightSource,
  type HighlightSourceContext,
  highlightSource,
} from "./source";

/*
 * 月ごとの、1 日あたりの平均。1 年分の記録を読み込まずに済むよう、日ごとの合計と月ごとの平均を SQL で求める
 */

const MS_PER_DAY = 24 * 60 * 60 * 1000;

/** きのうの月までの 1 年のはじめから、きのうまで */
export function recentMonthsRange({
  until,
}: HighlightSourceContext): DateRange {
  const today = new Date(until.getTime() - MS_PER_DAY);
  const yesterday = new Date(today.getTime() - MS_PER_DAY);
  const [firstMonth] = recentMonths(
    getNaiveLocalDateParts(yesterday),
    HIGHLIGHT_MONTHS,
  );
  return { from: localDateToUtcMidnight(firstMonth), until: today };
}

/** 日ごとの合計で読む列。`catIdsTable` と記録をつなぎ、`dayGroup` でまとめた文に使う */
export function dayColumns(occurredAt: SQLiteColumn, amount: SQLiteColumn) {
  return {
    catId: sql<string>`cat_ids.value`.as("cat_id"),
    month: sql<string>`strftime('%Y-%m', ${occurredAt}, 'unixepoch')`.as(
      "month",
    ),
    date: sql<string>`date(${occurredAt}, 'unixepoch')`.as("date"),
    amount: sql<number>`sum(${amount})`.as("amount"),
    latestAt: sql<number>`max(${occurredAt})`.as("latest_at"),
  };
}

/** 猫と日ごとにまとめる。日時は naive UTC の秒なので、割り算で日ごとに分けられる */
export function dayGroup(occurredAt: SQLiteColumn) {
  return [
    sql`cat_ids.value`,
    sql`${occurredAt} / ${sql.raw("86400")}`,
  ] as const;
}

/** その日のどの記録にも値があるか。合計が小さく見えないよう、値のない記録がある日は、日ごと除く */
export function isKnownDay(amount: SQLiteColumn) {
  return eq(count(), count(amount));
}

/** SQL で求めた naive UTC の秒を、日時にする */
export function secondsToDate(seconds: SQLWrapper) {
  return sql`${seconds}`.mapWith((value: number) => new Date(value * 1000));
}

/** 日ごとの合計（`dayColumns`）の文から、月ごとの平均の読み取りを作る */
export function monthlyAverages(
  { db }: HighlightSourceContext,
  days: SubqueryWithSelection<ReturnType<typeof dayColumns>, "days">,
): HighlightSource<MonthlyAverage[]> {
  return highlightSource(
    db
      .select({
        ownerId: days.catId,
        record: {
          month: days.month,
          average: sql<number>`avg(${days.amount})`.as("average"),
          dayCount: count().as("day_count"),
          latestAt: secondsToDate(max(days.latestAt)).as("latest_record_at"),
        },
      })
      .from(days)
      .groupBy(sql`${days.catId}`, sql`${days.month}`),
    (rows) => {
      const monthsByCat = groupByOwner(rows);
      return (catId) => monthsByCat.get(catId) ?? [];
    },
  );
}
