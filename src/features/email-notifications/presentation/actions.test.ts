// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ unsubscribeByToken: vi.fn() }));
vi.mock("./unsubscribe", () => ({
  unsubscribeByToken: mocks.unsubscribeByToken,
}));

const ENV = {};
vi.mock("@opennextjs/cloudflare", () => ({
  getCloudflareContext: () => ({ env: ENV }),
}));

const { unsubscribeFromEmailAction } = await import("./actions");

beforeEach(() => {
  vi.resetAllMocks();
  vi.spyOn(console, "error").mockImplementation(() => {});
});

describe("unsubscribeFromEmailAction", () => {
  it("ログインしていなくても、トークンのユーザーのメールを止める", async () => {
    mocks.unsubscribeByToken.mockResolvedValue(true);

    expect(await unsubscribeFromEmailAction("token")).toEqual({});

    expect(mocks.unsubscribeByToken).toHaveBeenCalledWith("token", ENV);
  });

  it("使えないトークン・文字列でない引数・保存の失敗では、エラーを返す", async () => {
    mocks.unsubscribeByToken.mockResolvedValue(false);
    expect(await unsubscribeFromEmailAction("token")).toHaveProperty("error");
    mocks.unsubscribeByToken.mockRejectedValue(new Error("D1_ERROR"));
    expect(await unsubscribeFromEmailAction("token")).toHaveProperty("error");
    mocks.unsubscribeByToken.mockClear();
    expect(
      await unsubscribeFromEmailAction(null as unknown as string),
    ).toHaveProperty("error");
    expect(mocks.unsubscribeByToken).not.toHaveBeenCalled();
  });
});
