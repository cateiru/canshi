import type { MetadataRoute } from "next";
import { HELP_INDEX_HREF } from "@/features/help/constants";
import { HELP_CATEGORIES, helpHref } from "@/features/help/topics";
import { requestOrigin } from "@/features/shared/requestOrigin";

/** クローラーに伝えるページ（`src/app/robots.ts` でクロールさせるページだけ） */
function sitemapPaths() {
  return [
    HELP_INDEX_HREF,
    ...HELP_CATEGORIES.flatMap((category) =>
      category.topics.map((topic) => helpHref(topic.slug)),
    ),
    "/terms",
    "/privacy",
  ];
}

/**
 * `/sitemap.xml`。ヘルプの一覧・記事と、利用規約・プライバシーポリシーを載せる。
 * 固定の公開 URL を持たないため、URL はアクセス先のドメインで組み立てる（sitemap.xml と同じホストの URL にする）
 */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const origin = await requestOrigin();
  return sitemapPaths().map((path) => ({ url: `${origin}${path}` }));
}
