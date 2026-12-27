import { SITE_ORIGIN } from "@/features/shared/siteOrigin";
import { HELP_INDEX_HREF } from "./constants";
import { HELP_CATEGORIES, helpHref } from "./topics";

/** クローラーに伝えるページ（`public/robots.txt` でクロールさせるページだけ） */
export function sitemapPaths(): string[] {
  return [
    HELP_INDEX_HREF,
    ...HELP_CATEGORIES.flatMap((category) =>
      category.topics.map((topic) => helpHref(topic.slug)),
    ),
    "/terms",
    "/privacy",
  ];
}

/** `public/sitemap.xml` の中身。`pnpm sitemap:generate` で書き出す（忘れると `sitemap.test.ts` が落ちる） */
export function renderSitemap(): string {
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    ...sitemapPaths().map(
      (path) => `  <url><loc>${SITE_ORIGIN}${path}</loc></url>`,
    ),
    "</urlset>",
    "",
  ].join("\n");
}
