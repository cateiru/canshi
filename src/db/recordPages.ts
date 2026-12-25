import {
  and,
  asc,
  desc,
  exists,
  gt,
  gte,
  inArray,
  isNull,
  lt,
  lte,
  or,
  sql,
} from "drizzle-orm";
import {
  alias,
  type SQLiteColumn,
  type SQLiteTable,
} from "drizzle-orm/sqlite-core";
import type { getDb } from "./client";

/** 猫に属し、論理削除する記録のテーブル */
type CatRecordTable = SQLiteTable & {
  id: SQLiteColumn;
  catId: SQLiteColumn;
  occurredAt: SQLiteColumn;
  deletedAt: SQLiteColumn;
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

/** 猫 1 匹分の、記録の 1 ページ */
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
 *
 * 猫を参照できるかは、呼び出し元で確かめておくこと
 */
export async function selectRecordPages<Table extends CatRecordTable>(
  db: ReturnType<typeof getDb>,
  table: Table,
  catIds: readonly string[],
  { direction, cursor, size }: RecordPageRequest,
): Promise<Map<string, RecordPage<Table["$inferSelect"]>>> {
  type Row = Table["$inferSelect"];
  const isNext = direction === "next";
  const order = isNext ? desc : asc;

  // 猫ごとに、インデックスの順に 1 件多く読み、続きがあるかを確かめる
  const candidates = aliasOf(table, "candidates");
  const pageIds = db
    .select({ id: candidates.id })
    .from(candidates)
    .where(
      and(
        sql`${candidates.catId} = cat_ids.value`,
        isNull(candidates.deletedAt),
        cursor ? beyond(candidates, cursor, isNext ? lt : gt) : undefined,
      ),
    )
    .orderBy(order(candidates.occurredAt), order(candidates.id))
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
              sql`${others.catId} = cat_ids.value`,
              isNull(others.deletedAt),
              beyond(others, cursor, isNext ? gte : lte),
            ),
          ),
      )
    : sql`0`;

  const rows = await db
    .select({
      catId: sql<string>`cat_ids.value`,
      hasOpposite: sql<number>`${hasOpposite}`,
      record: table as CatRecordTable,
    })
    .from(catIdsTable(catIds))
    .leftJoin(table as CatRecordTable, inArray(table.id, pageIds))
    .orderBy(order(table.occurredAt), order(table.id));

  const pages = new Map<string, RecordPage<Row>>();
  for (const { catId, hasOpposite, record } of rows) {
    const page = pages.get(catId) ?? {
      items: [],
      hasPreviousPage: isNext && Boolean(hasOpposite),
      hasNextPage: !isNext && Boolean(hasOpposite),
    };
    pages.set(catId, page);
    if (!record) {
      continue;
    }
    if (page.items.length < size) {
      page.items.push(record as Row);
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

/** 複数の猫の記録の件数を、1 つの文で数える。指定した猫はすべて Map に入れて返す（記録がなければ 0） */
export async function countRecords(
  db: ReturnType<typeof getDb>,
  table: CatRecordTable,
  catIds: readonly string[],
): Promise<Map<string, number>> {
  const counted = aliasOf(table, "counted");
  const count = db
    .select({ count: sql`COUNT(*)` })
    .from(counted)
    .where(
      and(sql`${counted.catId} = cat_ids.value`, isNull(counted.deletedAt)),
    );
  const rows = await db
    .select({
      catId: sql<string>`cat_ids.value`,
      count: sql<number>`(${count})`,
    })
    .from(catIdsTable(catIds));
  return new Map(rows.map(({ catId, count }) => [catId, count]));
}

/** 猫の ID の表（`cat_ids.value`）。JSON の 1 個の値で渡し、猫が多くてもバインドの上限に当たらないようにする */
export function catIdsTable(catIds: readonly string[]) {
  return sql`json_each(${JSON.stringify([...new Set(catIds)])}) AS cat_ids`;
}

function aliasOf(table: CatRecordTable, name: string) {
  return alias(table, name) as unknown as CatRecordTable;
}

/**
 * カーソルより古い（`lt`・`lte`）・新しい（`gt`・`gte`）位置にあるか。`lte`・`gte` では、カーソルの位置も含める。
 * 猫と日時のインデックスで絞れるよう、日時だけの条件を先に書く
 */
function beyond(
  table: CatRecordTable,
  { occurredAt, id }: RecordCursor,
  compare: typeof lt,
) {
  const isOlder = compare === lt || compare === lte;
  return and(
    (isOlder ? lte : gte)(table.occurredAt, occurredAt),
    or(
      (isOlder ? lt : gt)(table.occurredAt, occurredAt),
      compare(table.id, id),
    ),
  );
}
