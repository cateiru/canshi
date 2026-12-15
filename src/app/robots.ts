import type { MetadataRoute } from "next";
import { requestOrigin } from "@/features/shared/requestOrigin";

/**
 * 検索エンジン・AI のクローラーに読ませるページ（そのパスと、その下のパス）。
 * ログインしなくても読める説明のページだけにする。ログイン画面（`/login`）は LP（about.canshi.app）から
 * 案内するため、ほかのページと同じく読ませない。ここを変えたら `src/app/sitemap.ts` も合わせ、
 * 足したページには canonical（`src/features/shared/selfCanonical.ts`）も付ける
 */
const CRAWLABLE_PAGE_PATHS = ["/help", "/terms", "/privacy"];

/**
 * 上のページの表示に使うファイルと sitemap.xml。Google はページを描画して読むため、JavaScript・CSS・フォント
 * （`/_next/static/`）とヘルプのスクリーンショットを読めるようにする。共有したときのカード
 * （X などのクローラーも robots.txt に従う）のため、共有画像も読めるようにする
 */
const CRAWLABLE_ASSET_PATHS = [
  "/sitemap.xml",
  "/_next/static/",
  "/images/help/",
  "/opengraph-image",
];

/**
 * `/robots.txt`。ヘルプ・利用規約・プライバシーポリシーだけをクロールさせ、ほかのページは
 * すべてのクローラー（AI のクローラーも含む）に読ませない。先に一致した行を使うクローラーもあるため、
 * Allow を Disallow より先に書く（Next.js はこの順で書き出す）。
 * sitemap.xml の URL は、sitemap.xml と同じくアクセス先のドメインで組み立てる
 */
export default async function robots(): Promise<MetadataRoute.Robots> {
  return {
    rules: {
      userAgent: "*",
      allow: [...CRAWLABLE_PAGE_PATHS, ...CRAWLABLE_ASSET_PATHS],
      disallow: "/",
    },
    sitemap: `${await requestOrigin()}/sitemap.xml`,
  };
}
