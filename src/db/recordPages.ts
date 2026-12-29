import {
  and,
  asc,
  desc,
  exists,
  inArray,
  is,
  isNull,
  or,
  SQL,
  sql,
} from "drizzle-orm";
import {
  alias,
  type SQLiteColumn,
  type SQLiteTable,
} from "drizzle-orm/sqlite-core";
import type { getDb } from "./client";
import { type DateRange, withinDateRange } from "./dateRange";

/** 論理削除する記録のテーブル */
export type RecordTable = SQLiteTable & {
  id: SQLiteColumn;
  deletedAt: SQLiteColumn;
};

/** 猫に属し、日時が `occurredAt` の記録のテーブル */
type CatRecordTable = RecordTable & {
  catId: SQLiteColumn;
  occurredAt: SQLiteColumn;
};

/** 猫（`catId`）ごとに日時（`occurredAt`）の順で読むのではない記録の、読む列 */
export type RecordPageColumns<Table extends RecordTable> = {
  /** 記録が属するもの（猫・薬など）の ID の列。列だけで決まらないものは、`ownerId` に属する条件を返す */
  owner: (table: Table, ownerId: SQL) => SQLiteColumn | SQL;
  /** 並べる日時（秒）。インデックスの列に合わせる */
  at: (table: Table) => SQLiteColumn | SQL;
};

const CAT_RECORD_COLUMNS: RecordPageColumns<CatRecordTable> = {
  owner: ({ catId }) => catId,
  at: ({ occurredAt }) => occurredAt,
};

/** 一覧の中の位置。この日時・ID の記録がなくなっていても、続きを読める */
export type RecordCursor = { occurredAt: Date; id: string };

/** 一覧のどこを読むか */
export type RecordPageRequest = {
  /** 新しい順の一覧で、`next` は後ろ（古い記録）へ、`previous` は前（新しい記録）へ読む */
  direction: "next" | "previous";
  /** この位置の記録は含めず、その隣から読む。null なら一覧の端から読む */
  cursor: RecordCursor | null;
  size: number;
  /** この期間の記録だけを読む。省略すると、すべての期間 */
  range?: DateRange;
};

/** 1 匹の猫（など、記録が属するもの）の、記録の 1 ページ */
export type RecordPage<Row> = {
  /** 新しい順。前へ読んだときも同じ */
  items: Row[];
  /** `items` より新しい記録があるか */
  hasPreviousPage: boolean;
  /** `items` より古い記録があるか */
  hasNextPage: boolean;
};

/**
 * 複数の猫の記録を、猫ごとに 1 ページずつ、新しい順（同じ日時なら ID の順）に読む。猫の数だけ D1 と
 * 往復しないよう、1 つの文でまとめて読む。指定した猫はすべて Map に入れて返す（記録がなければ空のページ）。
 * 日時の列の名前が違う記録や、猫ではなく薬などに属する記録は、読む列を `columns` で指定する。
 *
 * 猫などを参照できるかは、呼び出し元で確かめておくこと
 */
export function selectRecordPages<Table extends CatRecordTable>(
  db: ReturnType<typeof getDb>,
  table: Table,
  catIds: readonly string[],
  request: RecordPageRequest,
): Promise<Map<string, RecordPage<Table["$inferSelect"]>>>;
export function selectRecordPages<Table extends RecordTable>(
  db: ReturnType<typeof getDb>,
  table: Table,
  ownerIds: readonly string[],
  request: RecordPageRequest,
  columns: RecordPageColumns<Table>,
): Promise<Map<string, RecordPage<Table["$inferSelect"]>>>;
export async function selectRecordPages(
  db: ReturnType<typeof getDb>,
  table: RecordTable,
  ownerIds: readonly string[],
  { direction, cursor, size, range }: RecordPageRequest,
  columns: RecordPageColumns<never> = CAT_RECORD_COLUMNS,
): Promise<Map<string, RecordPage<unknown>>> {
  const isNext = direction === "next";
  const order = isNext ? desc : asc;
  const { at } = columns;
  const position = (target: RecordTable) => ({
    at: at(target as never),
    id: target.id,
  });

  // 猫ごとに、インデックスの順に 1 件多く読み、続きがあるかを確かめる
  const candidates = aliasOf(table, "candidates");
  const candidate = position(candidates);
  const pageIds = db
    .select({ id: candidates.id })
    .from(candidates)
    .where(
      and(
        belongsTo(candidates as never, columns, range),
        cursor ? beyond(candidate, cursor, isNext ? "<" : ">") : undefined,
      ),
    )
    .orderBy(order(candidate.at), order(candidate.id))
    .limit(size + 1);

  // 読む向きと反対側に、記録が残っているか（カーソルの位置の記録も、反対側に数える）
  const others = aliasOf(table, "others");
  const hasOpposite = cursor
    ? exists(
        db
          .select({ found: sql`1` })
          .from(others)
          .where(
            and(
              belongsTo(others as never, columns, range),
              beyond(position(others), cursor, isNext ? ">=" : "<="),
            ),
          ),
      )
    : sql`0`;

  const row = position(table);
  const rows = await db
    .select({
      ownerId: sql<string>`cat_ids.value`,
      hasOpposite: sql<number>`${hasOpposite}`,
      record: table,
    })
    .from(catIdsTable(ownerIds))
    .leftJoin(table, inArray(table.id, pageIds))
    .orderBy(order(row.at), order(row.id));

  const pages = new Map<string, RecordPage<unknown>>();
  for (const { ownerId, hasOpposite, record } of rows) {
    const page = pages.get(ownerId) ?? {
      items: [],
      hasPreviousPage: isNext && Boolean(hasOpposite),
      hasNextPage: !isNext && Boolean(hasOpposite),
    };
    pages.set(ownerId, page);
    if (!record) {
      continue;
    }
    if (page.items.length < size) {
      page.items.push(record);
    } else if (isNext) {
      page.hasNextPage = true;
    } else {
      page.hasPreviousPage = true;
    }
  }
  if (!isNext) {
    for (const page of pages.values()) {
      page.items.reverse();
    }
  }
  return pages;
}

/**
 * すべて読んである `rows` から、`selectRecordPages` と同じ並び・同じ範囲の 1 ページを切り出す。
 * D1 の記録ではないもの（記念日など）を、記録のページと合わせるのに使う（`range` は見ない）
 */
export function pageOfRecords<Row>(
  rows: readonly Row[],
  { direction, cursor, size }: RecordPageRequest,
  positionOf: (row: Row) => RecordCursor,
): RecordPage<Row> {
  const isNext = direction === "next";
  const beyondCursor = rows.filter((row) => {
    const order = cursor ? compareRecords(positionOf(row), cursor) : null;
    return order === null || (isNext ? order > 0 : order < 0);
  });
  const hasOpposite = beyondCursor.length < rows.length;
  return mergeRecordPages(
    [
      {
        items: beyondCursor,
        hasPreviousPage: isNext && hasOpposite,
        hasNextPage: !isNext && hasOpposite,
      },
    ],
    { direction, size },
    positionOf,
  );
}

/**
 * 種類の違う記録のページを、`selectRecordPages` と同じ並びの 1 ページにまとめる。
 * どのページも、同じ範囲（`RecordPageRequest`）で読んでおくこと
 */
export function mergeRecordPages<Row>(
  pages: readonly RecordPage<Row>[],
  { direction, size }: Pick<RecordPageRequest, "direction" | "size">,
  positionOf: (row: Row) => RecordCursor,
): RecordPage<Row> {
  const isNext = direction === "next";
  const items = pages
    .flatMap((page) => page.items)
    .sort((a, b) => compareRecords(positionOf(a), positionOf(b)));
  const hasMore = items.length > size;
  return {
    items: isNext ? items.slice(0, size) : items.slice(-size),
    hasPreviousPage:
      pages.some((page) => page.hasPreviousPage) || (!isNext && hasMore),
    hasNextPage: pages.some((page) => page.hasNextPage) || (isNext && hasMore),
  };
}

/** 一覧の並び順（新しい順、同じ日時なら ID の逆順）で比べる */
function compareRecords(a: RecordCursor, b: RecordCursor): number {
  return (
    b.occurredAt.getTime() - a.occurredAt.getTime() ||
    (a.id === b.id ? 0 : a.id < b.id ? 1 : -1)
  );
}

/**
 * 複数の猫の記録の件数を、1 つの文で数える。指定した猫はすべて Map に入れて返す（記録がなければ 0）。
 * `columns` は `selectRecordPages` と同じ。`range` を渡すと、その期間の記録だけを数える
 */
export function countRecords(
  db: ReturnType<typeof getDb>,
  table: CatRecordTable,
  catIds: readonly string[],
): Promise<Map<string, number>>;
export function countRecords<Table extends RecordTable>(
  db: ReturnType<typeof getDb>,
  table: Table,
  ownerIds: readonly string[],
  columns: RecordPageColumns<Table>,
  range?: DateRange,
): Promise<Map<string, number>>;
export async function countRecords(
  db: ReturnType<typeof getDb>,
  table: RecordTable,
  ownerIds: readonly string[],
  columns: RecordPageColumns<never> = CAT_RECORD_COLUMNS,
  range?: DateRange,
): Promise<Map<string, number>> {
  const counted = aliasOf(table, "counted");
  const count = db
    .select({ count: sql`COUNT(*)` })
    .from(counted)
    .where(belongsTo(counted as never, columns, range));
  const rows = await db
    .select({
      ownerId: sql<string>`cat_ids.value`,
      count: sql<number>`(${count})`,
    })
    .from(catIdsTable(ownerIds));
  return new Map(rows.map(({ ownerId, count }) => [ownerId, count]));
}

/**
 * 猫の ID → 期間に入る記録の、`fields` の列だけを、古い順（同じ日時なら ID の順）に読む。記録のない猫は含まない。
 * グラフのように、期間に入るものをすべて使うときのためのもので、件数の上限はない。
 * `columns` は `selectRecordPages` と同じ
 */
export function selectRecordsInRange<
  Table extends CatRecordTable,
  Field extends keyof Table["$inferSelect"] & string,
>(
  db: ReturnType<typeof getDb>,
  table: Table,
  catIds: readonly string[],
  range: DateRange,
  fields: readonly Field[],
): Promise<Map<string, Pick<Table["$inferSelect"], Field>[]>>;
export function selectRecordsInRange<
  Table extends RecordTable,
  Field extends keyof Table["$inferSelect"] & string,
>(
  db: ReturnType<typeof getDb>,
  table: Table,
  ownerIds: readonly string[],
  range: DateRange,
  fields: readonly Field[],
  columns: RecordPageColumns<Table>,
): Promise<Map<string, Pick<Table["$inferSelect"], Field>[]>>;
export async function selectRecordsInRange(
  db: ReturnType<typeof getDb>,
  table: RecordTable,
  ownerIds: readonly string[],
  range: DateRange,
  fields: readonly string[],
  columns: RecordPageColumns<never> = CAT_RECORD_COLUMNS,
): Promise<Map<string, unknown[]>> {
  return groupByOwner(
    await recordsInRangeQuery(
      db,
      table,
      ownerIds,
      range,
      fields as never,
      columns as RecordPageColumns<RecordTable>,
    ),
  );
}

/**
 * `selectRecordsInRange` の文だけを作る。ほかの読み取りと一緒に、1 回の `db.batch` で読むときに使い、
 * 結果は `groupByOwner` で猫ごとにまとめる
 */
export function recordsInRangeQuery<
  Table extends RecordTable,
  Field extends keyof Table["$inferSelect"] & string,
>(
  db: ReturnType<typeof getDb>,
  table: Table,
  ownerIds: readonly string[],
  range: DateRange,
  fields: readonly Field[],
  columns: RecordPageColumns<Table>,
) {
  const columnOf = table as unknown as Table["_"]["columns"];
  const record = Object.fromEntries(
    fields.map((name) => [name, columnOf[name]]),
  ) as Pick<Table["_"]["columns"], Field>;
  return db
    .select({ ownerId: sql<string>`cat_ids.value`, record })
    .from(catIdsTable(ownerIds))
    .innerJoin(table, belongsTo(table, columns, range))
    .orderBy(asc(columns.at(table)), asc(table.id));
}

/** 属するもの（猫など）の ID → 記録。並び順は `rows` のまま */
export function groupByOwner<Row>(
  rows: readonly { ownerId: string; record: Row }[],
): Map<string, Row[]> {
  const records = new Map<string, Row[]>();
  for (const { ownerId, record } of rows) {
    const ofOwner = records.get(ownerId) ?? [];
    ofOwner.push(record);
    records.set(ownerId, ofOwner);
  }
  return records;
}

/** 削除されていない記録のうち、`catIdsTable` の行の猫（など）に属し、期間に入るもの */
export function belongsTo<Table extends RecordTable>(
  table: Table,
  { owner, at }: RecordPageColumns<Table>,
  range?: DateRange,
): SQL | undefined {
  const ownerId = sql`cat_ids.value`;
  const owned = owner(table, ownerId);
  return and(
    is(owned, SQL) ? owned : sql`${owned} = ${ownerId}`,
    isNull(table.deletedAt),
    range && withinDateRange(at(table), range),
  );
}

/** 猫（など）の ID の表（`cat_ids.value`）。JSON の 1 個の値で渡し、猫が多くてもバインドの上限に当たらないようにする */
export function catIdsTable(catIds: readonly string[]) {
  return sql`json_each(${JSON.stringify([...new Set(catIds)])}) AS cat_ids`;
}

function aliasOf(table: RecordTable, name: string) {
  return alias(table, name) as unknown as RecordTable;
}

/**
 * カーソルより古い（`<`・`<=`）・新しい（`>`・`>=`）位置にあるか。`<=`・`>=` では、カーソルの位置も含める。
 * 猫と日時のインデックスで絞れるよう、日時だけの条件を先に書く
 */
export function beyond(
  { at, id }: { at: SQLiteColumn | SQL; id: SQLiteColumn },
  cursor: RecordCursor,
  compare: "<" | "<=" | ">" | ">=",
) {
  const isOlder = compare.startsWith("<");
  const seconds = cursor.occurredAt.getTime() / 1000;
  return and(
    sql`${at} ${sql.raw(isOlder ? "<=" : ">=")} ${seconds}`,
    or(
      sql`${at} ${sql.raw(isOlder ? "<" : ">")} ${seconds}`,
      sql`${id} ${sql.raw(compare)} ${cursor.id}`,
    ),
  );
}
