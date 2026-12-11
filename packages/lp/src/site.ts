/**
 * LP の公開 URL（末尾の `/` なし）。canonical・OG の URL・sitemap.xml・robots.txt の絶対 URL に使う。
 * 公開するホスト名を変えるときは、ここと wrangler.jsonc の `routes` を揃える
 */
export const SITE_URL = "https://about.canshi.app";

/** サイト名（`og:site_name`・JSON-LD の `name`） */
export const SITE_NAME = "CANSHI";

/** サイト名の読み（JSON-LD の `alternateName`） */
export const SITE_NAME_READING = "キャンシ";

/** メインアプリの URL（末尾の `/` なし）。LP からアプリへのリンクはすべて絶対 URL にする */
export const APP_URL = "https://canshi.app";

/** メインアプリのページの絶対 URL（`appUrl("/login")` → `https://canshi.app/login`） */
export function appUrl(path: `/${string}`): string {
  return `${APP_URL}${path}`;
}

/** リポジトリの URL（CANSHI は MIT ライセンスのオープンソース） */
export const REPOSITORY_URL = "https://github.com/cateiru/canshi";

/** LP のページの絶対 URL（`siteUrl("/")` → `https://about.canshi.app/`） */
export function siteUrl(path: `/${string}`): string {
  return `${SITE_URL}${path}`;
}
