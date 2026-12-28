import type { APIRoute } from "astro";
import { siteUrl } from "../site";

/** すべてのクローラーにすべてのページを許可し、sitemap.xml の場所を伝える */
export const GET: APIRoute = () =>
  new Response(
    `User-agent: *\nAllow: /\n\nSitemap: ${siteUrl("/sitemap.xml")}\n`,
    {
      headers: { "Content-Type": "text/plain; charset=utf-8" },
    },
  );
