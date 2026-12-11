import { SITE_NAME, SITE_NAME_READING, siteUrl } from "../site";

/**
 * トップページに置く JSON-LD の WebSite。検索結果に出すサイト名を伝える
 * （https://developers.google.com/search/docs/appearance/site-names）。
 * FAQPage・SoftwareApplication は、Google のリッチリザルトの対象外（FAQ は終了済み・アプリは価格と評価が必須）
 * のため置かない
 */
export function websiteStructuredData() {
  return {
    "@context": "https://schema.org",
    "@type": "WebSite",
    name: SITE_NAME,
    alternateName: SITE_NAME_READING,
    url: siteUrl("/"),
    inLanguage: "ja",
  };
}

/**
 * JSON-LD を `<script type="application/ld+json">` の中身にする。値に `</script>` などが入っても
 * script 要素を閉じないよう、`<` を `<` にする（JSON としては同じ文字列）
 */
export function serializeStructuredData(data: unknown): string {
  return JSON.stringify(data).replace(/</g, "\\u003c");
}
