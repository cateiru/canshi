// @vitest-environment node
import { afterEach, describe, expect, it, vi } from "vitest";
import { createFakeRateLimiter } from "../testing/fakeRateLimiter";
import { isRateLimited } from "./rateLimiter";

const { getCloudflareContext } = vi.hoisted(() => ({
  getCloudflareContext: vi.fn(),
}));
vi.mock("@opennextjs/cloudflare", () => ({ getCloudflareContext }));

afterEach(() => {
  vi.restoreAllMocks();
  getCloudflareContext.mockReset();
});

describe("isRateLimited", () => {
  it("上限に達するまでは制限せず、達したら制限する", async () => {
    const limiter = createFakeRateLimiter(2);
    const env = { ACTION_RATE_LIMITER: limiter };
    const subject = { userId: "user-1" };

    expect(await isRateLimited("test-push", subject, { env })).toBe(false);
    expect(await isRateLimited("test-push", subject, { env })).toBe(false);
    expect(await isRateLimited("test-push", subject, { env })).toBe(true);
    expect(limiter.calls.map(({ key }) => key)).toEqual([
      "test-push:user:user-1",
      "test-push:user:user-1",
      "test-push:user:user-1",
    ]);
  });

  it("同じバインディングでも、スコープ・ユーザーごとに数える", async () => {
    const env = { ACTION_RATE_LIMITER: createFakeRateLimiter(1) };

    expect(
      await isRateLimited("test-push", { userId: "user-1" }, { env }),
    ).toBe(false);
    expect(
      await isRateLimited("record-export", { userId: "user-1" }, { env }),
    ).toBe(false);
    expect(
      await isRateLimited("test-push", { userId: "user-2" }, { env }),
    ).toBe(false);
    expect(
      await isRateLimited("test-push", { userId: "user-1" }, { env }),
    ).toBe(true);
  });

  it("重みを delta として渡す", async () => {
    const limiter = createFakeRateLimiter(100);
    const env = { MEDIA_UPLOAD_RATE_LIMITER: limiter };

    await isRateLimited("media-upload", { userId: "user-1" }, { env, cost: 3 });
    await isRateLimited("media-upload", { userId: "user-1" }, { env });

    expect(limiter.calls).toEqual([
      { key: "media-upload:user:user-1", delta: 3 },
      { key: "media-upload:user:user-1", delta: 1 },
    ]);
  });

  it("env を省略すると、getCloudflareContext のバインディングを使う", async () => {
    const limiter = createFakeRateLimiter(0);
    getCloudflareContext.mockReturnValue({
      env: { AUTH_RATE_LIMITER: limiter },
    });

    expect(await isRateLimited("login", { ip: "192.0.2.1" })).toBe(true);
    expect(limiter.calls).toEqual([{ key: "login:ip:192.0.2.1", delta: 1 }]);
  });

  it("バインディングがなければ制限しない", async () => {
    expect(
      await isRateLimited("oauth-register", { ip: "192.0.2.1" }, { env: {} }),
    ).toBe(false);
  });

  it("数を確かめられなければ制限しない", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const env = {
      EXTERNAL_ACCESS_RATE_LIMITER: {
        limit: () => Promise.reject(new Error("unavailable")),
      },
    };

    expect(await isRateLimited("api", { userId: "user-1" }, { env })).toBe(
      false,
    );
    expect(console.error).toHaveBeenCalled();
  });
});
