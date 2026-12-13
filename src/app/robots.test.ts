import { beforeEach, describe, expect, it, vi } from "vitest";

const { mockHeaders } = vi.hoisted(() => ({ mockHeaders: vi.fn() }));
vi.mock("next/headers", () => ({ headers: mockHeaders }));

import { HELP_CATEGORIES } from "@/features/help/topics";
import robots from "./robots";
import sitemap from "./sitemap";

function toArray(value: string | string[] | undefined) {
  if (value === undefined) {
    return [];
  }
  return Array.isArray(value) ? value : [value];
}

/** すべてのクローラー（`User-agent: *`）向けの規則 */
async function wildcardRule() {
  const { rules } = await robots();
  const rule = (Array.isArray(rules) ? rules : [rules]).find((item) =>
    toArray(item.userAgent).includes("*"),
  );
  if (!rule) {
    throw new Error("User-agent: * の規則がありません");
  }
  return rule;
}

/**
 * RFC 9309 の規則で、パスを読んでよいかを決める。一致したもののうち最も長いものを使い、
 * Allow と Disallow が同じ長さなら Allow を使う（Google・Bing と同じ）
 */
async function isAllowed(pathname: string) {
  const rule = await wildcardRule();
  const matches = [
    ...toArray(rule.allow).map((path) => ({ path, allow: true })),
    ...toArray(rule.disallow).map((path) => ({ path, allow: false })),
  ].filter(({ path }) => pathname.startsWith(path));
  if (matches.length === 0) {
    return true;
  }
  matches.sort(
    (a, b) =>
      b.path.length - a.path.length || Number(b.allow) - Number(a.allow),
  );
  return matches[0].allow;
}

beforeEach(() => {
  mockHeaders.mockReset();
  mockHeaders.mockResolvedValue(new Headers({ host: "cats.example.test" }));
});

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
  ])("%s はクロールさせる", async (pathname) => {
    expect(await isAllowed(pathname)).toBe(true);
  });

  it.each([
    "/",
    // ログイン画面は LP から案内するため、クロールさせない
    "/login",
    "/home",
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
  ])("%s はクロールさせない", async (pathname) => {
    expect(await isAllowed(pathname)).toBe(false);
  });

  it("アクセス先のドメインの sitemap.xml を伝える", async () => {
    expect((await robots()).sitemap).toBe(
      "https://cats.example.test/sitemap.xml",
    );
  });
});

describe("sitemap.xml", () => {
  async function sitemapPaths() {
    return (await sitemap()).map(({ url }) => {
      const parsed = new URL(url);
      expect(parsed.origin).toBe("https://cats.example.test");
      return parsed.pathname;
    });
  }

  it("ヘルプの一覧・すべての記事と、利用規約・プライバシーポリシーを載せる", async () => {
    const topicPaths = HELP_CATEGORIES.flatMap((category) =>
      category.topics.map((topic) => `/help/${topic.slug}`),
    );

    expect(await sitemapPaths()).toEqual([
      "/help",
      ...topicPaths,
      "/terms",
      "/privacy",
    ]);
  });

  it("robots.txt でクロールさせるページだけを載せる", async () => {
    for (const path of await sitemapPaths()) {
      expect(await isAllowed(path), path).toBe(true);
    }
  });

  it("同じページを 2 回載せない", async () => {
    const paths = await sitemapPaths();
    expect(new Set(paths).size).toBe(paths.length);
  });
});
