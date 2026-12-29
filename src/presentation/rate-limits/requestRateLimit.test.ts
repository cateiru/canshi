// @vitest-environment node
import { describe, expect, it } from "vitest";
import { createFakeRateLimiter } from "@/features/rate-limits/testing/fakeRateLimiter";
import { limitRequestByIp } from "./requestRateLimit";

function request(path: string, method = "GET", ip = "192.0.2.1") {
  return new Request(`https://canshi.example${path}`, {
    method,
    headers: { "CF-Connecting-IP": ip },
  });
}

/** 上限 1 回の環境。2 回目から断る */
function envWithLimit() {
  return {
    OAUTH_REGISTER_RATE_LIMITER: createFakeRateLimiter(1),
    AUTH_RATE_LIMITER: createFakeRateLimiter(1),
  };
}

describe("limitRequestByIp", () => {
  it("DCR の登録を IP アドレスごとに数え、超えたら OAuth のエラーの形で断る", async () => {
    const env = envWithLimit();

    expect(
      await limitRequestByIp(request("/oauth/register", "POST"), env),
    ).toBe(null);
    const limited = await limitRequestByIp(
      request("/oauth/register", "POST"),
      env,
    );

    expect(limited?.status).toBe(429);
    expect(limited?.headers.get("Retry-After")).toBe("60");
    expect(await limited?.json()).toEqual({
      error: "rate_limited",
      error_description: expect.any(String),
    });
    expect(env.OAUTH_REGISTER_RATE_LIMITER.calls.map(({ key }) => key)).toEqual(
      ["oauth-register:ip:192.0.2.1", "oauth-register:ip:192.0.2.1"],
    );
  });

  it("別の IP アドレスからの登録は数を分ける", async () => {
    const env = envWithLimit();

    await limitRequestByIp(request("/oauth/register", "POST"), env);

    expect(
      await limitRequestByIp(
        request("/oauth/register", "POST", "198.51.100.2"),
        env,
      ),
    ).toBe(null);
  });

  it("DCR の登録以外のメソッドは数えない", async () => {
    const env = envWithLimit();

    expect(await limitRequestByIp(request("/oauth/register"), env)).toBe(null);
    expect(await limitRequestByIp(request("/oauth/register"), env)).toBe(null);
    expect(env.OAUTH_REGISTER_RATE_LIMITER.calls).toEqual([]);
  });

  it("トークン・同意画面・ログインは、それぞれ数を分ける", async () => {
    const env = {
      OAUTH_REGISTER_RATE_LIMITER: createFakeRateLimiter(1),
      AUTH_RATE_LIMITER: createFakeRateLimiter(2),
    };

    for (const path of [
      "/oauth/token",
      "/oauth/authorize",
      "/oauth/consent",
      "/login/start",
      "/login/callback",
    ]) {
      expect(await limitRequestByIp(request(path, "POST"), env)).toBe(null);
    }
    // ログインの開始と戻り先は、同じ数に入れる
    expect(env.AUTH_RATE_LIMITER.calls.map(({ key }) => key)).toEqual([
      "oauth-token:ip:192.0.2.1",
      "oauth-authorize:ip:192.0.2.1",
      "oauth-consent:ip:192.0.2.1",
      "login:ip:192.0.2.1",
      "login:ip:192.0.2.1",
    ]);
    expect((await limitRequestByIp(request("/login/start"), env))?.status).toBe(
      429,
    );
    expect(await limitRequestByIp(request("/oauth/token", "POST"), env)).toBe(
      null,
    );
  });

  it("トークンは OAuth のエラーの形で、同意画面・ログインは文章で断る", async () => {
    const env = {
      OAUTH_REGISTER_RATE_LIMITER: createFakeRateLimiter(0),
      AUTH_RATE_LIMITER: createFakeRateLimiter(0),
    };

    const token = await limitRequestByIp(request("/oauth/token", "POST"), env);
    expect(token?.status).toBe(429);
    expect(token?.headers.get("Content-Type")).toContain("application/json");

    const login = await limitRequestByIp(request("/login/start"), env);
    expect(login?.status).toBe(429);
    expect(login?.headers.get("Content-Type")).toBe(
      "text/plain; charset=utf-8",
    );
    expect(login?.headers.get("Retry-After")).toBe("60");
    expect(await login?.text()).toContain("1 分ほど待ってから");
  });

  it("スマホアプリのログインは、入り口をログインと同じ数に、コードの交換を別の数に入れる", async () => {
    const env = envWithLimit();

    expect(await limitRequestByIp(request("/login/app"), env)).toBe(null);
    const exchange = request("/api/app/login/token", "POST");
    expect(await limitRequestByIp(exchange, env)).toBe(null);
    expect(env.AUTH_RATE_LIMITER.calls.map(({ key }) => key)).toEqual([
      "login:ip:192.0.2.1",
      "app-login-token:ip:192.0.2.1",
    ]);

    const limited = await limitRequestByIp(exchange, env);
    expect(limited?.status).toBe(429);
    expect(await limited?.json()).toMatchObject({ error: "rate_limited" });
  });

  it("ほかのパスは数えない", async () => {
    const env = {
      OAUTH_REGISTER_RATE_LIMITER: createFakeRateLimiter(0),
      AUTH_RATE_LIMITER: createFakeRateLimiter(0),
    };

    for (const path of ["/", "/login", "/mcp", "/api/v2/graphql", "/oauth"]) {
      expect(await limitRequestByIp(request(path, "POST"), env)).toBe(null);
    }
    expect(env.AUTH_RATE_LIMITER.calls).toEqual([]);
    expect(env.OAUTH_REGISTER_RATE_LIMITER.calls).toEqual([]);
  });
});
