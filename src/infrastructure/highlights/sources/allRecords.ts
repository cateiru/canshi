import { and, type SQL, sql } from "drizzle-orm";
import type { SQLiteColumn } from "drizzle-orm/sqlite-core";
import { type DateRange, withinDateRange } from "@/db/dateRange";
import {
  belongsTo,
  catIdsTable,
  type RecordPageColumns,
  type RecordTable,
} from "@/db/recordPages";
import {
  brushingRecords,
  cleaningRecords,
  cleaningTargets,
  feedingRecords,
  hospitalVisits,
  medicationDoses,
  memoRecords,
  poopRecords,
  shampooRecords,
  symptoms,
  vomitRecords,
  waterRecords,
  weightRecords,
} from "@/db/schema";
import { unionAll } from "@/db/unionAll";
import {
  type HighlightRecordCounts,
  RECORD_COUNT_MILESTONES,
  RECORD_MILESTONE_SHOWN_DAYS,
  RECORDED_DATE_DAYS,
} from "@/domain/highlights/sources";
import type { TimelineSourceType } from "@/domain/timeline/timelineEntry";
import { naiveUtcToInstant } from "@/shared/datetime";
import {
  type HighlightSourceContext,
  highlightSource,
  recentDays,
} from "../source";
import { MEDICATION_DOSE_COLUMNS } from "./medication";

/*
 * 種類を問わず、ねこの記録をまとめて読む
 */

/** `catIdsTable` の行の猫の、日時が `range`、付けた日時が `createdRange` に入る記録の、日時（`at`）を読む文 */
type SelectRecords = (range: DateRange, createdRange: DateRange) => SQL;

function records<Table extends RecordTable & { createdAt: SQLiteColumn }>(
  table: Table,
  columns: RecordPageColumns<Table>,
): SelectRecords {
  return (range, createdRange) =>
    sql`SELECT ${columns.at(table)} AS at FROM ${table} WHERE ${and(
      belongsTo(table, columns, range),
      withinDateRange(table.createdAt, createdRange),
    )}`;
}

const byCat = (table: { catId: SQLiteColumn }) => table.catId;
const occurredAt = (table: { occurredAt: SQLiteColumn }) => table.occurredAt;
const performedAt = (table: { performedAt: SQLiteColumn }) => table.performedAt;

/** タイムラインに出る記録（`src/infrastructure/timeline/pageQueries.ts`）のうち、家に属する支出を除いたもの */
const RECORDS: Record<Exclude<TimelineSourceType, "expense">, SelectRecords> = {
  feeding: records(feedingRecords, { owner: byCat, at: occurredAt }),
  poop: records(poopRecords, { owner: byCat, at: occurredAt }),
  weight: records(weightRecords, { owner: byCat, at: occurredAt }),
  vomit: records(vomitRecords, { owner: byCat, at: occurredAt }),
  water: records(waterRecords, { owner: byCat, at: occurredAt }),
  shampoo: records(shampooRecords, { owner: byCat, at: performedAt }),
  brushing: records(brushingRecords, { owner: byCat, at: performedAt }),
  cleaning: records(cleaningRecords, {
    // 猫ごとのインデックスはないため、猫の掃除対象からたどる
    owner: ({ cleaningTargetId }, catId) =>
      sql`${cleaningTargetId} IN (
        SELECT ${cleaningTargets.id} FROM ${cleaningTargets} WHERE ${cleaningTargets.catId} = ${catId}
      )`,
    at: performedAt,
  }),
  symptom: records(symptoms, { owner: byCat, at: ({ onsetAt }) => onsetAt }),
  medicationDose: records(medicationDoses, MEDICATION_DOSE_COLUMNS),
  hospitalVisit: records(hospitalVisits, {
    owner: byCat,
    at: ({ visitedAt }) => visitedAt,
  }),
  // 日付を残さないメモの日時は NULL で、どの期間にも入らない
  memo: records(memoRecords, {
    owner: byCat,
    at: ({ recordedAt }) => recordedAt,
  }),
};

const ALL_TIME: DateRange = { from: null, until: null };

function selectAllRecords(range: DateRange, createdRange = ALL_TIME): SQL {
  return unionAll(
    Object.values(RECORDS).map((select) => select(range, createdRange)),
  );
}

/** 記録のある日付（`HighlightSources` の `recordedDates`） */
export function recordedDates(context: HighlightSourceContext) {
  const records = selectAllRecords(recentDays(RECORDED_DATE_DAYS, context));
  return highlightSource(
    context.db
      .select({
        ownerId: sql<string>`cat_ids.value`.as("owner_id"),
        dates: sql<
          string[]
        >`(SELECT json_group_array(DISTINCT date(at, 'unixepoch')) FROM (${records}))`
          .mapWith(JSON.parse)
          .as("dates"),
      })
      .from(catIdsTable(context.catIds)),
    (rows) => {
      const datesByCat = new Map(
        rows.map(({ ownerId, dates }) => [ownerId, dates]),
      );
      return (catId) => datesByCat.get(catId) ?? [];
    },
  );
}

/** 記録の数（`HighlightSources` の `recordCounts`） */
export function recordCounts(context: HighlightSourceContext) {
  const { db, catIds, until } = context;
  const shownDays = recentDays(RECORD_MILESTONE_SHOWN_DAYS, context);
  // 長く使っている猫で、すべての記録を数えないようにする
  const countOf = (records: SQL) =>
    sql<number>`(SELECT count(*) FROM (${records} LIMIT ${RECORD_COUNT_MILESTONES[0]}))`;
  const range = { from: null, until };
  // 前の日付の記録をまとめて付けても数えられるよう、7 日間は、記録の日時ではなく、付けた実際の日時で決める
  const createdBefore = {
    from: null,
    until: shownDays.from && naiveUtcToInstant(shownDays.from),
  };
  return highlightSource(
    db
      .select({
        ownerId: sql<string>`cat_ids.value`.as("owner_id"),
        total: countOf(selectAllRecords(range)).as("total"),
        previous: countOf(selectAllRecords(range, createdBefore)).as(
          "previous",
        ),
      })
      .from(catIdsTable(catIds)),
    (rows) => {
      const countsByCat = new Map<string, HighlightRecordCounts>(
        rows.map(({ ownerId, ...counts }) => [ownerId, counts]),
      );
      return (catId) => countsByCat.get(catId) ?? { total: 0, previous: 0 };
    },
  );
}
