import {
  and,
  asc,
  count,
  eq,
  isNotNull,
  isNull,
  max,
  or,
  sql,
} from "drizzle-orm";
import { type DateRange, withinDateRange } from "@/db/dateRange";
import { catIdsTable, groupByOwner } from "@/db/recordPages";
import {
  memoLabels as memoLabelsTable,
  memoRecordLabels,
  memoRecords,
} from "@/db/schema";
import { aroundYearsAgo, type Period } from "@/domain/highlights/calculations";
import {
  MEMO_LABEL_RECENT_DAYS,
  MEMO_RECENT_DAYS,
  MEMO_YEARS_AGO,
} from "@/domain/highlights/sources";
import {
  addDays,
  getNaiveLocalDateParts,
  localDateToUtcMidnight,
} from "@/domain/notifications/rules/localDate";
import { memoRecordSortedAt } from "@/infrastructure/memo-records/queries";
import {
  type HighlightSourceContext,
  highlightSource,
  recentDays,
} from "../source";

/** カードに使うメモ（`HighlightSources` の `memos`）。古い順 */
export function memos(context: HighlightSourceContext) {
  const { db, catIds, now } = context;
  // 本文まで並べ替えに使わないよう、先に日時だけを読んで、カードに使うメモを選ぶ
  const ranked = db
    .select({
      ownerId: sql<string>`cat_ids.value`.as("owner_id"),
      id: memoRecords.id,
      at: sql<Date>`${memoRecordSortedAt}`
        .mapWith(memoRecords.recordedAt)
        .as("sorted_at"),
      position:
        sql<number>`row_number() OVER (PARTITION BY cat_ids.value ORDER BY ${memoRecordSortedAt}, ${memoRecords.id})`.as(
          "position",
        ),
    })
    .from(catIdsTable(catIds))
    .innerJoin(memoRecords, countedMemos(context))
    .as("ranked");
  const labelNames = db
    .select({ name: memoLabelsTable.name })
    .from(memoRecordLabels)
    .innerJoin(
      memoLabelsTable,
      eq(memoLabelsTable.id, memoRecordLabels.memoLabelId),
    )
    .where(eq(memoRecordLabels.memoRecordId, memoRecords.id))
    .orderBy(asc(memoLabelsTable.createdAt), asc(memoLabelsTable.name));
  const today = getNaiveLocalDateParts(now);
  const at = sql`${ranked.at}`;
  return highlightSource(
    db
      .select({
        ownerId: ranked.ownerId,
        record: {
          at: ranked.at,
          hasDate: sql<boolean>`${isNotNull(memoRecords.recordedAt)}`
            .mapWith(Boolean)
            .as("has_date"),
          content: memoRecords.content,
          labelNames: sql<
            string[]
          >`(SELECT json_group_array(name) FROM ${labelNames})`
            .mapWith(JSON.parse)
            .as("label_names"),
        },
      })
      .from(ranked)
      .innerJoin(memoRecords, eq(memoRecords.id, ranked.id))
      .where(
        or(
          eq(ranked.position, 1),
          withinDateRange(at, recentDays(MEMO_RECENT_DAYS, context)),
          ...MEMO_YEARS_AGO.map((years) =>
            withinDateRange(at, rangeOf(aroundYearsAgo(today, years))),
          ),
        ),
      )
      .orderBy(asc(ranked.at), asc(ranked.id)),
    (rows) => {
      const memosByCat = groupByOwner(rows);
      return (catId) => memosByCat.get(catId) ?? [];
    },
  );
}

/** この猫のメモに付いているラベルと、付いているメモの数。作った順 */
export function memoLabels(context: HighlightSourceContext) {
  const { from } = recentDays(MEMO_LABEL_RECENT_DAYS, context);
  return highlightSource(
    context.db
      .select({
        ownerId: sql<string>`cat_ids.value`,
        record: {
          name: memoLabelsTable.name,
          count: count().as("memo_count"),
          previousCount: count(
            sql`CASE WHEN ${withinDateRange(memoRecordSortedAt, { from: null, until: from })} THEN 1 END`,
          ).as("previous_count"),
          latestAt: sql<Date>`${max(memoRecordSortedAt)}`
            .mapWith(memoRecords.recordedAt)
            .as("latest_at"),
        },
      })
      .from(catIdsTable(context.catIds))
      .innerJoin(memoRecords, countedMemos(context))
      .innerJoin(
        memoRecordLabels,
        eq(memoRecordLabels.memoRecordId, memoRecords.id),
      )
      .innerJoin(
        memoLabelsTable,
        eq(memoLabelsTable.id, memoRecordLabels.memoLabelId),
      )
      .groupBy(sql`cat_ids.value`, memoLabelsTable.id)
      .orderBy(asc(memoLabelsTable.createdAt), asc(memoLabelsTable.name)),
    (rows) => {
      const labelsByCat = groupByOwner(rows);
      return (catId) => labelsByCat.get(catId) ?? [];
    },
  );
}

/** 猫の、きょうまでのメモ。日付を残さないメモは、一覧と同じく作成した日時で数える */
function countedMemos({ until }: HighlightSourceContext) {
  return and(
    sql`${memoRecords.catId} = cat_ids.value`,
    isNull(memoRecords.deletedAt),
    withinDateRange(memoRecordSortedAt, { from: null, until }),
  );
}

function rangeOf({ from, to }: Period): DateRange {
  return {
    from: localDateToUtcMidnight(from),
    until: localDateToUtcMidnight(addDays(to, 1)),
  };
}
