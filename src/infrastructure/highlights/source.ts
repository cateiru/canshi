import type { BatchItem } from "drizzle-orm/batch";
import type { getDb } from "@/db/client";
import type { DateRange } from "@/db/dateRange";

const MS_PER_DAY = 24 * 60 * 60 * 1000;

/** 読み取りに使うもの */
export type HighlightSourceContext = {
  db: ReturnType<typeof getDb>;
  catIds: readonly string[];
  /** naive UTC の今。読む期間の始まりを決めるのに使う */
  now: Date;
  /** きょうの終わり（あしたの 0 時）。先の日付で入力された記録を除くのに使う */
  until: Date;
};

/** きょうまでの `days` 日間 */
export function recentDays(
  days: number,
  { until }: HighlightSourceContext,
): DateRange {
  return { from: new Date(until.getTime() - days * MS_PER_DAY), until };
}

/** 1 つの文と、その結果から猫ごとの値を取り出す関数 */
export type HighlightSource<Value> = {
  statement: BatchItem<"sqlite">;
  valuesOf: (rows: unknown) => (catId: string) => Value;
};

/**
 * ハイライトに使う読み取りを 1 つ作る。文はほかの読み取りと一緒に 1 回の `db.batch` で実行されるため、
 * ここでは `await` しない。
 *
 * `db.batch` では、1 つの文で読む列の名前が重なると値がずれる。名前の同じ列を 2 つのテーブルから読むときは
 * 別名を付ける（重なると、テスト用の DB ではエラーになる）
 */
export function highlightSource<Statement extends BatchItem<"sqlite">, Value>(
  statement: Statement,
  valuesOf: (rows: Statement["_"]["result"]) => (catId: string) => Value,
): HighlightSource<Value> {
  return { statement, valuesOf };
}
