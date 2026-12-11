import type { APIRoute } from "astro";
import { siteUrl } from "../site";

/** 検索結果に出すページの一覧。ページを足したらここにも足す（404 は入れない） */
const PAGE_PATHS = ["/"] as const;

export const GET: APIRoute = () => {
  const urls = PAGE_PATHS.map(
    (path) => `  <url>\n    <loc>${siteUrl(path)}</loc>\n  </url>`,
  ).join("\n");
  return new Response(
    `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`,
    { headers: { "Content-Type": "application/xml; charset=utf-8" } },
  );
};
