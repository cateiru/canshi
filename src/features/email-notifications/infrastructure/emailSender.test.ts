// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";
import { getEmailConfig } from "./emailSender";

const ENV = {
  EMAIL: { send: vi.fn() } as unknown as SendEmail,
  APP_ORIGIN: "https://canshi.example",
  NOTIFICATION_EMAIL_FROM: "noreply@canshi.example",
  EMAIL_UNSUBSCRIBE_SECRET: "test-email-unsubscribe-secret-0123456789",
};

const consoleError = vi.spyOn(console, "error");

beforeEach(() => {
  consoleError.mockReset();
});

describe("getEmailConfig", () => {
  it("すべてそろっていれば、送信の設定を返す", () => {
    expect(getEmailConfig(ENV)).toEqual({
      binding: ENV.EMAIL,
      origin: ENV.APP_ORIGIN,
      from: ENV.NOTIFICATION_EMAIL_FROM,
      unsubscribeSecret: ENV.EMAIL_UNSUBSCRIBE_SECRET,
    });
  });

  it("送信のバインディングがない環境では、ログを残さずに送信をスキップする", () => {
    expect(getEmailConfig({ ...ENV, EMAIL: undefined })).toBeNull();
    expect(consoleError).not.toHaveBeenCalled();
  });

  it("配信停止の鍵だけがなければ、メールを送らずにエラーを残す", () => {
    expect(
      getEmailConfig({ ...ENV, EMAIL_UNSUBSCRIBE_SECRET: undefined }),
    ).toBeNull();
    expect(consoleError).toHaveBeenCalled();
  });
});
