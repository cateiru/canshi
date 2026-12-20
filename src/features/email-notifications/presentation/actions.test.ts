// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  isRateLimited: vi.fn(),
  requestTestEmail: vi.fn(),
  setEmailNotificationEnabled: vi.fn(),
}));
vi.mock("@/features/auth/presentation/session", () => ({
  requireUser: async () => ({ id: "user-1" }),
}));
vi.mock("@/features/rate-limits/infrastructure/rateLimiter", () => ({
  isRateLimited: mocks.isRateLimited,
}));
vi.mock("../application/mutations", () => ({
  requestTestEmail: mocks.requestTestEmail,
  setEmailNotificationEnabled: mocks.setEmailNotificationEnabled,
}));

const { requestTestEmailAction, setEmailNotificationEnabledAction } =
  await import("./actions");

beforeEach(() => {
  vi.resetAllMocks();
  vi.spyOn(console, "error").mockImplementation(() => {});
  mocks.isRateLimited.mockResolvedValue(false);
});

describe("setEmailNotificationEnabledAction", () => {
  it("ログイン中のユーザーの設定を変える", async () => {
    expect(await setEmailNotificationEnabledAction(true)).toEqual({});

    expect(mocks.setEmailNotificationEnabled).toHaveBeenCalledWith(
      "user-1",
      true,
    );
  });

  it("真偽値でない引数では、設定を変えない", async () => {
    const result = await setEmailNotificationEnabledAction(
      "false" as unknown as boolean,
    );

    expect(result.error).toBeDefined();
    expect(mocks.setEmailNotificationEnabled).not.toHaveBeenCalled();
  });
});

describe("requestTestEmailAction", () => {
  it("予約したら、次のスケジュール実行の時刻を返す", async () => {
    vi.useFakeTimers({ now: new Date("2026-12-20T09:07:00Z") });
    mocks.requestTestEmail.mockResolvedValue({ outcome: "requested" });

    expect(await requestTestEmailAction()).toEqual({
      scheduledAt: "2026-12-20T09:15:00.000Z",
    });
    vi.useRealTimers();
  });

  it("別の端末でオフにしていたら、オンにするよう案内する", async () => {
    mocks.requestTestEmail.mockResolvedValue({ outcome: "not-subscribed" });

    expect(await requestTestEmailAction()).toEqual({
      error: expect.stringContaining("オフになっています"),
    });
  });

  it("短い時間に集中したら、予約しない", async () => {
    mocks.isRateLimited.mockResolvedValue(true);

    expect(await requestTestEmailAction()).toHaveProperty("error");

    expect(mocks.isRateLimited).toHaveBeenCalledWith("test-email", {
      userId: "user-1",
    });
    expect(mocks.requestTestEmail).not.toHaveBeenCalled();
  });
});
