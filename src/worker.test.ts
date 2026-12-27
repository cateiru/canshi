// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createTestDb, TEST_D1 } from "@/db/testing/testDb";
import { SESSION_COOKIE_NAME } from "@/features/auth/domain/sessionToken";
import { createSession } from "@/features/auth/infrastructure/sessions";
import { insertHouseholds } from "@/features/graphql/testing/fixtures";
import { createServer } from "@/server/app";

vi.mock("@/db/client", () => import("@/db/testing/testDb"));

// Workers のランタイムにしかないモジュールと、ビルドで作るものを置き換える
vi.mock("cloudflare:workers", () => ({ WorkflowEntrypoint: class {} }));
vi.mock("@/features/mcp/presentation/agent", () => ({
  createCanshiMcpHandler: () => ({ fetch: () => new Response("MCP") }),
}));
type Options = {
  defaultHandler: { fetch: (...args: unknown[]) => Promise<Response> };
};
vi.mock("@cloudflare/workers-oauth-provider", () => ({
  AuthorizationError: class extends Error {},
  CimdFetchError: class extends Error {},
  default: class {
    constructor(private readonly options: Options) {}
    /** OAuth・MCP のもの以外は、そのまま次に渡す（トークンのエンドポイントは、ライブラリが応答する代わり） */
    fetch(request: Request, env: unknown, ctx: unknown) {
      return new URL(request.url).pathname === "/oauth/token"
        ? Response.json({ error: "invalid_request" }, { status: 400 })
        : this.options.defaultHandler.fetch(request, env, ctx);
    }
  },
}));
const pages = vi.hoisted(() => ({
  fetch: vi.fn(
    async () =>
      new Response("画面", { headers: { "Cache-Control": "no-cache" } }),
  ),
}));
vi.mock("../.open-next/worker.js", () => ({ default: pages }));

const { default: worker } = await import("./worker");

const limiter = { limit: vi.fn(async () => ({ success: true })) };
const env = {
  DB: TEST_D1,
  AUTH_RATE_LIMITER: limiter,
  APP_GRAPHQL_RATE_LIMITER: limiter,
} as unknown as Env;
const ctx = { waitUntil: () => {} } as unknown as ExecutionContext;

const request = (path: string, init?: RequestInit) =>
  worker.fetch(
    new Request(`https://canshi.test${path}`, init) as Parameters<
      typeof worker.fetch
    >[0],
    env,
    ctx,
  );

let cookie: string;

beforeEach(async () => {
  await insertHouseholds((await createTestDb()).db);
  const { token } = await createSession("user-1", undefined, TEST_D1);
  cookie = `${SESSION_COOKIE_NAME}=${token}`;
  limiter.limit.mockResolvedValue({ success: true });
  vi.clearAllMocks();
  vi.spyOn(console, "error").mockImplementation(() => {});
});

/** サーバーの経路。`:token` のようなところは、存在しない値で埋める */
const ROUTES = createServer(pages)
  .routes.filter(({ path }) => path !== "/*" && path !== "/login/*")
  .map(({ method, path }) => ({
    method: method === "ALL" ? "GET" : method,
    path: path.replaceAll(/:\w+/g, "unknown").replace("*", "unknown"),
  }));

describe("Worker", () => {
  it.each(ROUTES)(
    "$method $path は、画面に渡さず、残し方を付けて返す",
    async ({ method, path }) => {
      for (const headers of [undefined, { Cookie: cookie }]) {
        const response = await request(path, { method, headers });

        expect(response.headers.get("Cache-Control")).toMatch(
          path === "/api/app/compatibility" ? /^public/ : /no-store/,
        );
      }
      expect(pages.fetch).not.toHaveBeenCalled();
    },
  );

  it("画面には、画面のハンドラーの応答をそのまま返す", async () => {
    const response = await request("/cats");

    expect(await response.text()).toBe("画面");
    expect(response.headers.get("Cache-Control")).toBe("no-cache");
  });

  it("OAuth と、回数の制限で断った応答も、どこにも残さない", async () => {
    const token = await request("/oauth/token", { method: "POST" });
    expect(token.headers.get("Cache-Control")).toBe("private, no-store");

    limiter.limit.mockResolvedValue({ success: false });
    const limited = await request("/login/start");
    expect(limited.status).toBe(429);
    expect(limited.headers.get("Cache-Control")).toBe("no-store");
  });

  it("API・写真の配信に当てはまるものがなければ、画面に渡さず 404 にする", async () => {
    for (const path of ["/api/unknown", "/media", "/calendar"]) {
      expect((await request(path)).status).toBe(404);
    }
    expect(pages.fetch).not.toHaveBeenCalled();
  });

  it("末尾の / は外した URL へ送る", async () => {
    const response = await request("/api/v1/cats/?limit=1");

    expect(response.status).toBe(308);
    expect(response.headers.get("Location")).toBe(
      "https://canshi.test/api/v1/cats?limit=1",
    );
  });

  it("処理に失敗したら 500 にし、URL（トークンが入ることがある）はログに残さない", async () => {
    // Auth0 の設定がないため、ログインを始められない
    const response = await request("/login/start?callbackUrl=%2Fsecret");

    expect(response.status).toBe(500);
    expect(await response.text()).toBe("Internal Server Error");
    expect(JSON.stringify(vi.mocked(console.error).mock.calls)).not.toContain(
      "secret",
    );
  });
});
