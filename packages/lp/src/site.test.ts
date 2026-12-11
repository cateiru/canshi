import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { appUrl, SITE_URL, siteUrl } from "./site";

const WRANGLER_CONFIG = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../wrangler.jsonc",
);

describe("SITE_URL", () => {
  it("wrangler.jsonc のカスタムドメインと同じホスト名にする（canonical・sitemap.xml の URL が公開先と一致する）", () => {
    const config = readFileSync(WRANGLER_CONFIG, "utf8");
    const patterns = [
      ...config.matchAll(/"pattern":\s*"([^"]+)",\s*"custom_domain":\s*true/g),
    ].map((match) => match[1]);

    expect(patterns).toEqual([new URL(SITE_URL).host]);
  });

  it("https で、末尾に / を付けない", () => {
    expect(SITE_URL).toMatch(/^https:\/\/[^/]+$/);
  });
});

describe("siteUrl・appUrl", () => {
  it("パスを付けた絶対 URL にする", () => {
    expect(siteUrl("/")).toBe("https://about.canshi.app/");
    expect(appUrl("/login")).toBe("https://canshi.app/login");
  });
});
