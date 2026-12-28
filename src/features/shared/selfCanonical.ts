import type { Metadata } from "next";

/**
 * クロールさせるページ（`public/robots.txt`）の `metadata.alternates`。
 * クエリを除いたそのページの URL を canonical にする（`./` は Next.js がページのパスで解決し、
 * ルートレイアウトの `metadataBase`、つまり本番の公開 URL にする）。
 *
 * 規約・ポリシーの `?callbackUrl=`、ヘルプの `?householdId=` のように、同じ内容をクエリ付きの URL でも
 * 開けるため、canonical がないとクエリ付きの URL を検索エンジンが別のページとして扱い、
 * 「重複しています。ユーザーにより、正規ページとして選択されていません」と判定される
 */
export const SELF_CANONICAL_ALTERNATES = {
  canonical: "./",
} as const satisfies Metadata["alternates"];
