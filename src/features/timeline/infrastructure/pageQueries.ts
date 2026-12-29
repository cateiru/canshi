import { and, eq, is, isNotNull, SQL, sql } from "drizzle-orm";
import type { SQLiteColumn } from "drizzle-orm/sqlite-core";
import { getDb } from "@/db/client";
import type { DateRange } from "@/db/dateRange";
import {
  belongsTo,
  catIdsTable,
  countRecords,
  type RecordPage,
  type RecordPageColumns,
  type RecordPageRequest,
  type RecordTable,
  selectRecordPages,
} from "@/db/recordPages";
import {
  brushingRecords,
  cats,
  cleaningRecords,
  expenseRecords,
  feedingRecords,
  hospitalVisits,
  medicationDoses,
  medications,
  memoRecords,
  poopRecords,
  shampooRecords,
  symptoms,
  vomitRecords,
  waterRecords,
  weightRecords,
} from "@/db/schema";
import type { TimelineSourceType } from "@/domain/timeline/timelineEntry";
import { EXPENSE_COLUMNS } from "@/features/expenses/infrastructure/ownerQueries";

/*
 * タイムラインの記録を、種別ごとに 1 ページずつ読む（猫を参照できるかは呼び出し元で確かめる）。
 * 月ごとに読む `listTimelineForMonth` と違い、期間を決めなくても、新しい記録から少しずつさかのぼれる
 */

/**
 * 記録の種別 1 つの読み方。`listTimelineForMonth` と同じく、メモリーへ移した猫では、
 * メモリーへ移した日より後の記録を除く
 */
function source<Table extends RecordTable>(
  table: Table,
  { owner, at }: RecordPageColumns<Table>,
  occurredAt: (record: Table["$inferSelect"]) => Date,
) {
  const columns: RecordPageColumns<Table> = {
    owner: (target, catId) =>
      and(
        ownedBy(owner(target, catId), catId),
        // 記録の日時は時計の数字をそのまま UTC として保存しているため、UTC の日付が記録した日付になる
        sql`NOT EXISTS (SELECT 1 FROM ${cats} WHERE ${cats.id} = ${catId} AND ${cats.memorialDate} < date(${at(target)}, 'unixepoch'))`,
      ) as SQL,
    at,
  };
  return {
    occurredAt,
    listPages: (
      catIds: readonly string[],
      page: RecordPageRequest,
      d1: D1Database,
    ) => selectRecordPages(getDb(d1), table, catIds, page, columns),
    count: (catIds: readonly string[], range: DateRange, d1: D1Database) =>
      countRecords(getDb(d1), table, catIds, columns, range),
    listDates: (catIds: readonly string[], range: DateRange, d1: D1Database) =>
      getDb(d1)
        .selectDistinct({
          catId: sql<string>`cat_ids.value`,
          date: sql<string>`date(${at(table)}, 'unixepoch')`,
        })
        .from(catIdsTable(catIds))
        .innerJoin(table, belongsTo(table, columns, range)),
  };
}

function ownedBy(owner: SQLiteColumn | SQL, catId: SQL): SQL {
  return is(owner, SQL) ? owner : sql`${owner} = ${catId}`;
}

const SOURCES = {
  feeding: source(
    feedingRecords,
    { owner: (table) => table.catId, at: (table) => table.occurredAt },
    (record) => record.occurredAt,
  ),
  poop: source(
    poopRecords,
    { owner: (table) => table.catId, at: (table) => table.occurredAt },
    (record) => record.occurredAt,
  ),
  weight: source(
    weightRecords,
    { owner: (table) => table.catId, at: (table) => table.occurredAt },
    (record) => record.occurredAt,
  ),
  vomit: source(
    vomitRecords,
    { owner: (table) => table.catId, at: (table) => table.occurredAt },
    (record) => record.occurredAt,
  ),
  water: source(
    waterRecords,
    { owner: (table) => table.catId, at: (table) => table.occurredAt },
    (record) => record.occurredAt,
  ),
  shampoo: source(
    shampooRecords,
    { owner: (table) => table.catId, at: (table) => table.performedAt },
    (record) => record.performedAt,
  ),
  brushing: source(
    brushingRecords,
    { owner: (table) => table.catId, at: (table) => table.performedAt },
    (record) => record.performedAt,
  ),
  cleaning: source(
    cleaningRecords,
    { owner: (table) => table.catId, at: (table) => table.performedAt },
    (record) => record.performedAt,
  ),
  symptom: source(
    symptoms,
    { owner: (table) => table.catId, at: (table) => table.onsetAt },
    (record) => record.onsetAt,
  ),
  medicationDose: source(
    medicationDoses,
    {
      // 削除した服薬予定の投薬実績は出さない
      owner: (table, catId) =>
        and(
          eq(table.catId, catId),
          sql`EXISTS (SELECT 1 FROM ${medications} WHERE ${medications.id} = ${table.medicationId} AND ${medications.deletedAt} IS NULL)`,
        ) as SQL,
      at: (table) => table.occurredAt,
    },
    (record) => record.occurredAt,
  ),
  hospitalVisit: source(
    hospitalVisits,
    { owner: (table) => table.catId, at: (table) => table.visitedAt },
    (record) => record.visitedAt,
  ),
  expense: source(
    expenseRecords,
    EXPENSE_COLUMNS.cat,
    (record) => record.spentAt,
  ),
  memo: source(
    memoRecords,
    {
      // 日付を残さないメモは出さない
      owner: (table, catId) =>
        and(eq(table.catId, catId), isNotNull(table.recordedAt)) as SQL,
      at: (table) => table.recordedAt,
    },
    (record) => record.recordedAt as Date,
  ),
} satisfies Record<TimelineSourceType, unknown>;

type Sources = typeof SOURCES;

/** タイムラインに出す記録。`record` は、テーブルの行そのもの */
export type TimelineRecord = {
  [Type in TimelineSourceType]: {
    type: Type;
    id: string;
    occurredAt: Date;
    record: Parameters<Sources[Type]["occurredAt"]>[0];
  };
}[TimelineSourceType];

/** 猫ごとの、`type` の記録の 1 ページ（`selectRecordPages`） */
export async function listTimelineRecordPages(
  type: TimelineSourceType,
  catIds: readonly string[],
  page: RecordPageRequest,
  d1: D1Database,
): Promise<Map<string, RecordPage<TimelineRecord>>> {
  // 種別と行の型の組み合わせは `SOURCES` で決まるが、`type` が決まるまで型では表せない
  const { listPages, occurredAt } = SOURCES[type] as Sources["poop"];
  const pages = await listPages(catIds, page, d1);
  return new Map(
    [...pages].map(([catId, { items, ...page }]) => [
      catId,
      {
        ...page,
        items: items.map(
          (record) =>
            ({
              type,
              id: record.id,
              occurredAt: occurredAt(record),
              record,
            }) as TimelineRecord,
        ),
      },
    ]),
  );
}

/** 猫ごとの、期間内の `type` の記録の件数 */
export function countTimelineRecords(
  type: TimelineSourceType,
  catIds: readonly string[],
  range: DateRange,
  d1: D1Database,
): Promise<Map<string, number>> {
  return SOURCES[type].count(catIds, range, d1);
}

/** 猫の ID → 期間内の、`type` の記録がある日付（YYYY-MM-DD。重複なし）。記録のない猫は含まない */
export async function listTimelineRecordDates(
  type: TimelineSourceType,
  catIds: readonly string[],
  range: DateRange,
  d1: D1Database,
): Promise<Map<string, string[]>> {
  const datesByCatId = new Map<string, string[]>();
  for (const { catId, date } of await SOURCES[type].listDates(
    catIds,
    range,
    d1,
  )) {
    const dates = datesByCatId.get(catId) ?? [];
    dates.push(date);
    datesByCatId.set(catId, dates);
  }
  return datesByCatId;
}
