import type { ParseOptions } from "graphql";
import { AppGraphqlError } from "./errors";

/*
 * 1 回のクエリで使う資源（D1 の読み取り・応答の大きさ）の上限
 */

/** 本文の大きさの上限（バイト）。ファイルは GraphQL で送らないため、小さくてよい */
export const MAX_REQUEST_BODY_BYTES = 256 * 1024;

/** 構文解析の上限。字句の数で数える。大きなクエリの解析・検証に時間を使わないようにする */
export const PARSE_OPTIONS: ParseOptions = { maxLexicalTokens: 3_000 };

/** 入れ子の深さ */
export const MAX_QUERY_DEPTH = 10;
/**
 * 選んだ項目の数。同じ項目に別名を付けて並べたものも数える。いちばん多いのはタイムラインの画面で、1 件はどれか
 * 1 種類の記録だが、すべての種類の項目を足して数えるため 400 近くになる
 */
export const MAX_QUERY_BREADTH = 500;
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
