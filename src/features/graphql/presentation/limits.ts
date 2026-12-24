import type { ParseOptions } from "graphql";
import { RECORD_PAGE_SIZE } from "@/features/shared/pagination";
import type { GraphqlBuilder } from "./builder";
import { AppGraphqlError, invalidInputError } from "./errors";

/*
 * 1 回のクエリで使う資源（D1 の読み取り・応答の大きさ）の上限
 */

/** 本文の大きさの上限（バイト）。ファイルは GraphQL で送らないため、小さくてよい */
export const MAX_REQUEST_BODY_BYTES = 256 * 1024;

/** 構文解析の上限。字句の数で数える。大きなクエリの解析・検証に時間を使わないようにする */
export const PARSE_OPTIONS: ParseOptions = { maxLexicalTokens: 3_000 };

/** 入れ子の深さ */
export const MAX_QUERY_DEPTH = 10;
/** 選んだ項目の数。同じ項目に別名を付けて並べたものも数える */
export const MAX_QUERY_BREADTH = 300;
/** 応答に含まれる項目のおおよその数。一覧は、件数を掛けて数える */
export const MAX_QUERY_COMPLEXITY = 50_000;

/** 件数の決まっていない一覧（猫など）を、何件とみなして数えるか */
const DEFAULT_LIST_MULTIPLIER = 10;

/** 上限の数え方（`@pothos/plugin-complexity`）。超えたら、リゾルバーを 1 つも呼ばずに断る */
export const COMPLEXITY_OPTIONS = {
  limit: {
    depth: MAX_QUERY_DEPTH,
    breadth: MAX_QUERY_BREADTH,
    complexity: MAX_QUERY_COMPLEXITY,
  },
  defaultListMultiplier: DEFAULT_LIST_MULTIPLIER,
  complexityError: () =>
    new AppGraphqlError(
      "QUERY_TOO_COMPLEX",
      "一度に読む項目が多すぎます。クエリを分けてください",
    ),
};

/** 一覧の 1 ページの件数の上限 */
export const MAX_PAGE_SIZE = 100;

type PageArgs = { page: number; pageSize: number };

/** ページに分けた一覧の引数。`toPageArgs` で確かめてから使う */
export function pageArgs(builder: GraphqlBuilder) {
  return builder.args((t) => ({
    page: t.int({
      required: true,
      defaultValue: 1,
      description: "ページ番号（1 から）。最後のページより後なら最後のページ",
    }),
    pageSize: t.int({
      required: true,
      defaultValue: RECORD_PAGE_SIZE,
      description: `1 ページの件数（${MAX_PAGE_SIZE} まで）`,
    }),
  }));
}

/** 一覧の引数が範囲に入っていることを確かめる。上限を超えた件数は、黙って減らさずに断る */
export function toPageArgs({ page, pageSize }: PageArgs): PageArgs {
  const fieldErrors: Record<string, string[]> = {};
  if (page < 1) {
    fieldErrors.page = ["ページ番号は 1 以上で指定してください"];
  }
  if (pageSize < 1 || pageSize > MAX_PAGE_SIZE) {
    fieldErrors.pageSize = [
      `件数は 1 から ${MAX_PAGE_SIZE} で指定してください`,
    ];
  }
  if (Object.keys(fieldErrors).length > 0) {
    throw invalidInputError(fieldErrors);
  }
  return { page, pageSize };
}

/** ページに分けた一覧の、上限の数え方。1 ページの件数を掛ける */
export function pageComplexity({ pageSize }: { pageSize: number }) {
  return { field: 1, multiplier: Math.max(pageSize, 1) };
}
