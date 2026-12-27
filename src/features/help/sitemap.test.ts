// @vitest-environment node
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { SITE_ORIGIN } from "@/features/shared/siteOrigin";
import { renderSitemap, sitemapPaths } from "./sitemap";
import { HELP_CATEGORIES } from "./topics";

const robots = readFileSync("public/robots.txt", "utf8")
  .split("\n")
  .map((line) => line.match(/^([\w-]+): (.+)$/))
  .filter((match) => match !== null)
  .map(([, name, value]) => ({ name, value }));

/**
 * RFC 9309 の規則で、パスを読んでよいかを決める。一致したもののうち最も長いものを使い、
 * Allow と Disallow が同じ長さなら Allow を使う（Google・Bing と同じ）
 */
function isAllowed(pathname: string) {
  const [longest] = robots
    .filter(
      ({ name, value }) =>
        (name === "Allow" || name === "Disallow") && pathname.startsWith(value),
    )
    .sort(
      (a, b) =>
        b.value.length - a.value.length || (a.name === "Allow" ? -1 : 1),
    );
  return longest?.name !== "Disallow";
}

describe("robots.txt", () => {
  it.each([
    "/help",
    "/help/feeding-modes",
    "/help/records/poop-records",
    "/terms",
    "/privacy",
    "/sitemap.xml",
    // ページの描画に使うファイル
    "/_next/static/chunks/app.js",
    "/_next/static/media/font.woff2",
    "/images/help/record-feeding.webp",
    "/opengraph-image.png",
  ])("%s はクロールさせる", (pathname) => {
    expect(isAllowed(pathname)).toBe(true);
  });

  it.each([
    "/",
    // ログイン画面は LP から案内するため、クロールさせない
    "/login",
    "/cats",
    "/cats/abc/poop-records",
    "/settings",
    "/settings/appearance",
    "/release-notes",
    "/contact",
    "/households",
    "/invitations/token",
    "/oauth/authorize",
    "/offline",
    "/api/v1/openapi.json",
    "/calendar/abc.ics",
    "/media/asset-1",
    "/images/bcs/bcs-1-fill.png",
    "/manifest.webmanifest",
  ])("%s はクロールさせない", (pathname) => {
    expect(isAllowed(pathname)).toBe(false);
  });

  it("すべてのクローラーに同じ規則を伝え、sitemap.xml の場所を伝える", () => {
    expect(
      robots.filter(({ name }) => !["Allow", "Disallow"].includes(name)),
    ).toEqual([
      { name: "User-Agent", value: "*" },
      { name: "Sitemap", value: `${SITE_ORIGIN}/sitemap.xml` },
    ]);
  });
});

describe("sitemap.xml", () => {
  it("書き出したファイルが、ヘルプの記事の一覧と合っている", async () => {
    await expect(renderSitemap()).toMatchFileSnapshot(
      "../../../public/sitemap.xml",
    );
  });

  it("ヘルプの一覧・すべての記事と、利用規約・プライバシーポリシーを載せる", () => {
    const topicPaths = HELP_CATEGORIES.flatMap((category) =>
      category.topics.map((topic) => `/help/${topic.slug}`),
    );

    expect(sitemapPaths()).toEqual([
      "/help",
      ...topicPaths,
      "/terms",
      "/privacy",
    ]);
  });

  it("robots.txt でクロールさせるページだけを、1 回ずつ載せる", () => {
    const paths = sitemapPaths();

    expect(paths.filter((path) => !isAllowed(path))).toEqual([]);
    expect(new Set(paths).size).toBe(paths.length);
  });
});
