/**
 * 本番の公開 URL のオリジン。`wrangler.toml` の `APP_ORIGIN`・`routes` と同じにする（`siteOrigin.test.ts` で確かめる）。
 *
 * 画面の HTML は、誰がどのホストで開いても同じものを返す。そのため、HTML に書く絶対 URL（canonical・共有画像・
 * ヘルプの URL の例）は、アクセス先ではなくこれから作る
 */
export const SITE_ORIGIN = "https://canshi.app";
