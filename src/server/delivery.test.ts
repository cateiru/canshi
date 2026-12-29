// @vitest-environment node
import { readFileSync } from "node:fs";
import type { RouteConfigEntry } from "@react-router/dev/routes";
import { describe, expect, it, vi } from "vitest";
import { sitemapPaths } from "@/presentation/help/sitemap";
import { PRIVACY_AMENDMENTS } from "@/presentation/legal/privacyAmendments";
import { TERMS_AMENDMENTS } from "@/presentation/legal/termsAmendments";
import routerConfig from "../../react-router.config";
import { createServer } from "./app";
import { pages } from "./pages";
import { matchesPath, SERVER_PATHS, WORKER_PATHS } from "./paths";

// 本番の配信（Workers の静的なファイル）の設定が、画面とサーバーの経路に合っているかを確かめる。
// 開発サーバーは同じ設定を使わないため、漏れがあっても本番でしか気付けない

vi.mock("@react-router/dev/routes", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@react-router/dev/routes")>()),
  getAppDirectory: () => "src/app",
}));
const { default: routes } = await import("@/app/routes");

/** すべての画面の URL。`:catId` のようなところは、そのまま残す。`?` の付いた省略できるところは、ある・なしの両方にする */
function pagePaths(entries: RouteConfigEntry[], parent = ""): string[] {
  return entries.flatMap(({ path, children }) => {
    const current = path ? `${parent}/${path}`.replace(/^\/+/, "/") : parent;
    if (children) {
      return pagePaths(children, current);
    }
    const optional = /\/:\w+\?$/;
    return optional.test(current)
      ? [current.replace(optional, ""), current.replace("?", "")]
      : [current];
  });
}

const PAGE_PATHS = pagePaths(routes).filter((path) => path !== "/*");
const prerendered = routerConfig.prerender;
const redirects = readFileSync("public/_redirects", "utf8")
  .split("\n")
  .filter((line) => line && !line.startsWith("#"))
  .map((line) => line.split(" "));

/** `_redirects` の規則に当てはまるか。`*` はどの文字にも、`:token` は `/` のほかの文字に当てはまる */
function isRewritten(pathname: string) {
  return redirects.some(([from]) =>
    new RegExp(`^${from.replace("*", ".*").replace(/:\w+/g, "[^/]+")}$`).test(
      pathname,
    ),
  );
}

describe("画面の配信", () => {
  it("中身まで HTML にするページに、ヘルプ・規約と、すべての改定の差分が入っている", () => {
    expect([...prerendered].sort()).toEqual(
      [
        ...sitemapPaths(),
        "/terms/changes",
        ...TERMS_AMENDMENTS.map((a) => `/terms/changes/${a.effectiveOn}`),
        "/privacy/changes",
        ...PRIVACY_AMENDMENTS.map((a) => `/privacy/changes/${a.effectiveOn}`),
        "/offline",
      ].sort(),
    );
  });

  // 日付・種類の入ったパスは、値ごとの HTML がある（上のテストと、sitemap.xml のテストで確かめている）
  const withValues = new Set([
    "/help/records/:recordType",
    "/terms/changes/:date",
    "/privacy/changes/:date",
  ]);
  it.each(PAGE_PATHS.filter((path) => !withValues.has(path)))(
    "%s を直接開ける",
    (path) => {
      expect(
        path === "/" ||
          prerendered.includes(path) ||
          isRewritten(path) ||
          matchesPath(path, WORKER_PATHS),
      ).toBe(true);
    },
  );

  it("共通の HTML を返す規則は、どれも 200 で index.html を返し、中身まで HTML にしたページを覆わない", () => {
    expect(redirects.length).toBeGreaterThan(0);
    for (const [, to, status] of redirects) {
      expect([to, status]).toEqual(["/", "200"]);
    }
    expect(prerendered.filter(isRewritten)).toEqual([]);
  });
});

describe("Worker が先に応答するパス", () => {
  it("wrangler.toml と src/server/paths.ts が合っている", () => {
    const [, list] =
      readFileSync("wrangler.toml", "utf8").match(
        /^run_worker_first = (\[[^\]]*\])/m,
      ) ?? [];

    expect(JSON.parse(list.replace(/,\s*\]/, "]"))).toEqual(WORKER_PATHS);
    // Cloudflare の上限
    expect(WORKER_PATHS.length).toBeLessThanOrEqual(100);
  });

  it("サーバーの経路は、すべて Worker が応答する", () => {
    const paths = createServer(pages)
      .routes.map(({ path }) => path)
      .filter((path) => !["/*", "/login/*"].includes(path));

    expect(paths.length).toBeGreaterThan(0);
    expect(paths.filter((path) => !matchesPath(path, SERVER_PATHS))).toEqual(
      [],
    );
  });

  it("画面の URL は、同意画面のほかは Worker を通さない", () => {
    expect(
      PAGE_PATHS.filter((path) => matchesPath(path, WORKER_PATHS)),
    ).toEqual(["/oauth/authorize"]);
  });
});

describe("pages", () => {
  const assets = {
    fetch: vi.fn(async (input: Request | URL) => {
      const url = input instanceof URL ? input : new URL(input.url);
      return url.pathname === "/"
        ? new Response("画面", {
            headers: { "Cache-Control": "public, max-age=0, must-revalidate" },
          })
        : new Response(null, {
            status: 404,
            headers: { "Cache-Control": "public, max-age=31536000, immutable" },
          });
    }),
  };
  const get = (path: string, headers?: HeadersInit) =>
    pages.fetch(
      new Request(`https://canshi.test${path}`, { headers }),
      { ASSETS: assets } as unknown as Env,
      {} as ExecutionContext,
    );

  it("ファイルがあれば、そのまま返す", async () => {
    const response = await get("/");

    expect(response.status).toBe(200);
    expect(response.headers.get("Cache-Control")).toBe(
      "public, max-age=0, must-revalidate",
    );
  });

  it("存在しない URL を開いたときは、画面の HTML を 404 で返す", async () => {
    const response = await get("/unknown", {
      Accept: "text/html,application/xhtml+xml,*/*;q=0.8",
    });

    expect(response.status).toBe(404);
    expect(await response.text()).toBe("画面");
    expect(response.headers.get("Cache-Control")).toBe("no-store");
  });

  it("JavaScript などが見つからなかったことを、ブラウザに覚えさせない", async () => {
    const response = await get("/assets/root-abc.js", { Accept: "*/*" });

    expect(response.status).toBe(404);
    expect(await response.text()).toBe("Not Found");
    expect(response.headers.get("Cache-Control")).toBe("no-store");
  });
});
