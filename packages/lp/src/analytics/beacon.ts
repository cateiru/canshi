/**
 * Cloudflare Web Analytics のビーコン（見られているページと表示の速さを送るスクリプト）。
 * 読み込めるスクリプトと送り先は public/_headers の Content-Security-Policy で決めているため、ここと揃える。
 * 中身のバージョンを固定する方法がなく、SRI（integrity）は付けられない
 * https://developers.cloudflare.com/web-analytics/faq/
 */
export const BEACON_SCRIPT_URL =
  "https://static.cloudflareinsights.com/beacon.min.js";

/** ビーコンが情報を送るオリジン。自動の差し込みと違い、手で埋め込んだときは LP のドメインではなくここへ送る */
export const BEACON_ENDPOINT_ORIGIN = "https://cloudflareinsights.com";

/**
 * `<script data-cf-beacon="…">` に渡す設定。
 * ビーコンは既定で、ヘッダーの「#features」などのページ内リンクの移動も、別のページを見たものとして数える。
 * LP は移動のたびに HTML を読み込み直す静的なページなので、`spa: false` で読み込んだときだけ数える
 */
export function beaconConfig(token: string): string {
  return JSON.stringify({ token, spa: false });
}
