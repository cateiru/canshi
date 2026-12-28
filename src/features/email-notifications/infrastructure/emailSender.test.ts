// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";
import { getEmailConfig, sendEmail } from "./emailSender";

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

describe("sendEmail", () => {
  const send =
    vi.fn<(message: EmailMessageBuilder) => Promise<EmailSendResult>>();
  const config = {
    binding: { send } as unknown as SendEmail,
    from: ENV.NOTIFICATION_EMAIL_FROM,
    origin: ENV.APP_ORIGIN,
    unsubscribeSecret: ENV.EMAIL_UNSUBSCRIBE_SECRET,
  };
  const message = {
    subject: "テストメール",
    text: "テキストの本文",
    oneClickUnsubscribeUrl:
      "https://canshi.example/unsubscribe/token/one-click",
  };

  beforeEach(() => {
    send.mockReset();
    send.mockResolvedValue({ messageId: "message-1" });
  });

  it("テキストと HTML の両方の本文を送る", async () => {
    expect(
      await sendEmail(config, "mother@example.com", {
        ...message,
        html: "<p>HTML の本文</p>",
      }),
    ).toEqual({ outcome: "sent" });

    expect(send).toHaveBeenCalledWith(
      expect.objectContaining({
        text: "テキストの本文",
        html: "<p>HTML の本文</p>",
      }),
    );
  });

  it("HTML を作れなかったときは、テキストの本文だけで送る", async () => {
    await sendEmail(config, "mother@example.com", { ...message, html: null });

    const [sent] = send.mock.calls[0];
    expect(sent.text).toBe("テキストの本文");
    expect(sent).not.toHaveProperty("html");
  });
});
