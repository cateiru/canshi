import { and, desc, getTableColumns, inArray, isNull, sql } from "drizzle-orm";
import type { SQLiteColumn, SQLiteTable } from "drizzle-orm/sqlite-core";
import { chunkForBoundParameters } from "./batch";
import type { getDb } from "./client";

/** 猫に属し、論理削除する記録のテーブル */
type CatRecordTable = SQLiteTable & {
  catId: SQLiteColumn;
  occurredAt: SQLiteColumn;
  deletedAt: SQLiteColumn;
};

/** 猫 1 匹分の、記録の 1 ページ */
export type RecordPage<Row> = {
  /** 新しい順 */
  items: Row[];
  /** 実際のページ。最後のページより後を指定したときは、最後のページ */
  page: number;
  /** 総ページ数（記録が 0 件でも 1） */
  totalPages: number;
  /** すべてのページを合わせた件数 */
  totalCount: number;
};

/**
 * 複数の猫の記録を、猫ごとに同じページだけ、新しい順に読む。猫の数だけ D1 と往復しないよう、
 * 1 つの文でまとめて読む（猫が多いときだけ、バインドの上限に収まるよう分ける）。
 * 指定した猫はすべて Map に入れて返す（記録がなければ空のページ）。
 *
 * 猫を参照できるかは、呼び出し元で確かめておくこと
 */
export async function selectRecordPages<Table extends CatRecordTable>(
  db: ReturnType<typeof getDb>,
  table: Table,
  catIds: readonly string[],
  { page, pageSize }: { page: number; pageSize: number },
): Promise<Map<string, RecordPage<Table["$inferSelect"]>>> {
  type Row = Table["$inferSelect"];
  const pages = new Map<string, RecordPage<Row>>();
  const uniqueCatIds = [...new Set(catIds)];
  for (const catId of uniqueCatIds) {
    pages.set(catId, { items: [], page: 1, totalPages: 1, totalCount: 0 });
  }

  // D1 は数値を実数としてバインドする。ページを求める割り算の余りを切り捨てるため、整数に直す
  const size = sql`CAST(${pageSize} AS INTEGER)`;
  const pageIndex = sql`CAST(${page - 1} AS INTEGER)`;
  const newestFirst = sql.join(
    // 同じ日時の記録は、後から追加したものを先にして、ページをまたいで重ならないようにする
    [desc(table.occurredAt), desc(sql`${table}.rowid`)],
    sql`, `,
  );

  // ページの大きさ（2 か所）・ページ番号の 3 個分を差し引いて分割する
  for (const chunk of chunkForBoundParameters(uniqueCatIds, 3)) {
    const ranked = db
      .select({
        record: getTableColumns(table),
        totalCount: sql<number>`COUNT(*) OVER (PARTITION BY ${table.catId})`.as(
          "total_count",
        ),
        position:
          sql<number>`ROW_NUMBER() OVER (PARTITION BY ${table.catId} ORDER BY ${newestFirst})`.as(
            "position",
          ),
      })
      .from(table as SQLiteTable)
      .where(and(inArray(table.catId, chunk), isNull(table.deletedAt)))
      .as("ranked");
    const rows = await db
      .select()
      .from(ranked)
      .where(
        sql`(${ranked.position} - 1) / ${size} = MIN(${pageIndex}, (${ranked.totalCount} - 1) / ${size})`,
      )
      .orderBy(sql`${ranked.position}`);

    for (const row of rows) {
      const record = row.record as Row & { catId: string };
      const result = pages.get(record.catId);
      if (!result) {
        continue;
      }
      result.items.push(record);
      result.totalCount = row.totalCount;
      result.totalPages = Math.ceil(row.totalCount / pageSize);
      result.page = Math.min(page, result.totalPages);
    }
  }
  return pages;
}
