import {
  and,
  asc,
  desc,
  exists,
  inArray,
  isNull,
  or,
  type SQL,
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
type RecordTable = SQLiteTable & {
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
  /** 記録が属するもの（猫・薬など）の ID */
  owner: (table: Table) => SQLiteColumn;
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
  { direction, cursor, size }: RecordPageRequest,
  { owner, at }: RecordPageColumns<never> = CAT_RECORD_COLUMNS,
): Promise<Map<string, RecordPage<unknown>>> {
  const isNext = direction === "next";
  const order = isNext ? desc : asc;
  const ownerOf = (target: RecordTable) => owner(target as never);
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
        sql`${ownerOf(candidates)} = cat_ids.value`,
        isNull(candidates.deletedAt),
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
              sql`${ownerOf(others)} = cat_ids.value`,
              isNull(others.deletedAt),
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
 * 複数の猫の記録の件数を、1 つの文で数える。指定した猫はすべて Map に入れて返す（記録がなければ 0）。
 * 猫ではなく薬などに属する記録は、数える列を `columns` で指定する
 */
export function countRecords(
  db: ReturnType<typeof getDb>,
  table: RecordTable & { catId: SQLiteColumn },
  catIds: readonly string[],
): Promise<Map<string, number>>;
export function countRecords<Table extends RecordTable>(
  db: ReturnType<typeof getDb>,
  table: Table,
  ownerIds: readonly string[],
  columns: Pick<RecordPageColumns<Table>, "owner">,
): Promise<Map<string, number>>;
export async function countRecords(
  db: ReturnType<typeof getDb>,
  table: RecordTable,
  ownerIds: readonly string[],
  { owner }: Pick<RecordPageColumns<never>, "owner"> = CAT_RECORD_COLUMNS,
): Promise<Map<string, number>> {
  const counted = aliasOf(table, "counted");
  const count = db
    .select({ count: sql`COUNT(*)` })
    .from(counted)
    .where(
      and(
        sql`${owner(counted as never)} = cat_ids.value`,
        isNull(counted.deletedAt),
      ),
    );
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
  { owner, at }: RecordPageColumns<never> = CAT_RECORD_COLUMNS,
): Promise<Map<string, unknown[]>> {
  const columns = table as unknown as Record<string, SQLiteColumn>;
  const position = at(table as never);
  const rows = await db
    .select({
      ownerId: sql<string>`cat_ids.value`,
      record: Object.fromEntries(fields.map((name) => [name, columns[name]])),
    })
    .from(catIdsTable(ownerIds))
    .innerJoin(table, sql`${owner(table as never)} = cat_ids.value`)
    .where(and(isNull(table.deletedAt), withinDateRange(position, range)))
    .orderBy(asc(position), asc(table.id));
  const records = new Map<string, unknown[]>();
  for (const { ownerId, record } of rows) {
    const ofOwner = records.get(ownerId) ?? [];
    ofOwner.push(record);
    records.set(ownerId, ofOwner);
  }
  return records;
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
function beyond(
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
