// @vitest-environment node
import { describe, expect, it, vi } from "vitest";
import { createFakeRateLimiter } from "@/features/rate-limits/testing/fakeRateLimiter";
import { withMcpRateLimit } from "./rateLimit";

function setup(limit: number) {
  const limiter = createFakeRateLimiter(limit);
  const env = { EXTERNAL_ACCESS_RATE_LIMITER: limiter } as unknown as Env;
  const apiHandler = { fetch: vi.fn(async () => new Response("ok")) };
  const handler = withMcpRateLimit(apiHandler);
  const call = (props: Record<string, unknown> | undefined) =>
    handler.fetch(
      new Request("https://canshi.test/mcp", {
        method: "POST",
      }) as Parameters<typeof handler.fetch>[0],
      env,
      { props } as unknown as ExecutionContext,
    );
  return { limiter, apiHandler, call };
}

describe("withMcpRateLimit", () => {
  it("上限までは、そのまま MCP のハンドラに渡す", async () => {
    const { apiHandler, call, limiter } = setup(2);

    expect((await call({ userId: "user-1" })).status).toBe(200);
    expect((await call({ userId: "user-1" })).status).toBe(200);

    expect(apiHandler.fetch).toHaveBeenCalledTimes(2);
    expect(limiter.calls.map(({ key }) => key)).toEqual([
      "mcp:user:user-1",
      "mcp:user:user-1",
    ]);
  });

  it("超えたら、ハンドラに渡さず JSON-RPC のエラーの形の 429 で断る", async () => {
    const { apiHandler, call } = setup(1);
    await call({ userId: "user-1" });

    const response = await call({ userId: "user-1" });

    expect(response.status).toBe(429);
    expect(response.headers.get("Retry-After")).toBe("60");
    expect(await response.json()).toEqual({
      jsonrpc: "2.0",
      error: { code: -32000, message: expect.stringContaining("1 分ほど") },
      id: null,
    });
    expect(apiHandler.fetch).toHaveBeenCalledTimes(1);
  });

  it("ユーザーごとに数える", async () => {
    const { call } = setup(1);
    await call({ userId: "user-1" });

    expect((await call({ userId: "user-2" })).status).toBe(200);
  });

  it("ユーザーの分からないトークンは数えずに渡す", async () => {
    const { apiHandler, call, limiter } = setup(0);

    expect((await call({})).status).toBe(200);
    expect((await call(undefined)).status).toBe(200);

    expect(apiHandler.fetch).toHaveBeenCalledTimes(2);
    expect(limiter.calls).toEqual([]);
  });
});
