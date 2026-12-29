import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { Config } from "@react-router/dev/config";

// このファイルでは `@/` が使えず、ヘルプの記事・規約の改定の一覧は import できないため、ファイルから読む。
// 漏れがないかは `src/server/delivery.test.ts` で確かめている

/** クローラーに読ませるページ（ヘルプ・利用規約・プライバシーポリシー） */
const sitemapPaths = matchAll(
  "public/sitemap.xml",
  /<loc>https:\/\/[^/]+(\/[^<]*)<\/loc>/g,
);

function amendmentPaths(basePath: string, file: string) {
  return [
    basePath,
    ...matchAll(file, /effectiveOn: "([\d-]+)"/g).map(
      (date) => `${basePath}/${date}`,
    ),
  ];
}

function matchAll(file: string, pattern: RegExp) {
  return Array.from(
    readFileSync(join(import.meta.dirname, file), "utf8").matchAll(pattern),
    ([, value]) => value,
  );
}

export default {
  appDirectory: "src/app",
  ssr: false,
  // JavaScript を動かさなくても本文を読めるよう、中身まで HTML にするページ。ほかのページは、どの URL でも同じ HTML
  // （`build/client/index.html`）を返し（`public/_redirects`）、ブラウザで描く
  prerender: [
    ...sitemapPaths,
    ...amendmentPaths(
      "/terms/changes",
      "src/presentation/legal/termsAmendments.tsx",
    ),
    ...amendmentPaths(
      "/privacy/changes",
      "src/presentation/legal/privacyAmendments.tsx",
    ),
    "/offline",
  ],
} satisfies Config;
