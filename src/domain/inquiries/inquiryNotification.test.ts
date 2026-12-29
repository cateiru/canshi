import { describe, expect, it } from "vitest";
import {
  INQUIRY_REPLIED_NOTIFICATION_BODY_LENGTH,
  inquiryPath,
  inquiryRepliedDedupeKey,
  inquiryRepliedNotificationMessage,
} from "./inquiryNotification";

describe("inquiryRepliedNotificationMessage", () => {
  it("本文は返信そのもので、会話のページを開く", () => {
    expect(
      inquiryRepliedNotificationMessage("inquiry-1", " 確認しました。\n"),
    ).toEqual({
      title: "お問い合わせに返信がありました",
      body: "確認しました。",
      url: "/contact/inquiry-1",
    });
  });

  it("長い返信は先頭だけにし、末尾を「…」にする", () => {
    const { body } = inquiryRepliedNotificationMessage(
      "inquiry-1",
      "あ".repeat(INQUIRY_REPLIED_NOTIFICATION_BODY_LENGTH + 1),
    );
    expect(body).toBe(
      `${"あ".repeat(INQUIRY_REPLIED_NOTIFICATION_BODY_LENGTH)}…`,
    );
    expect(
      inquiryRepliedNotificationMessage(
        "inquiry-1",
        "あ".repeat(INQUIRY_REPLIED_NOTIFICATION_BODY_LENGTH),
      ).body,
    ).toBe("あ".repeat(INQUIRY_REPLIED_NOTIFICATION_BODY_LENGTH));
  });

  it("絵文字（サロゲートペア）の途中では切らない", () => {
    const { body } = inquiryRepliedNotificationMessage(
      "inquiry-1",
      "🐱".repeat(INQUIRY_REPLIED_NOTIFICATION_BODY_LENGTH + 1),
    );
    expect(body).toBe(
      `${"🐱".repeat(INQUIRY_REPLIED_NOTIFICATION_BODY_LENGTH)}…`,
    );
  });
});

describe("inquiryPath", () => {
  it("ID は URL の一部として扱えるようにする", () => {
    expect(inquiryPath("a/b")).toBe("/contact/a%2Fb");
  });
});

describe("inquiryRepliedDedupeKey", () => {
  it("返信のメッセージごとのキーにする", () => {
    expect(inquiryRepliedDedupeKey("message-1")).toBe(
      "inquiry_replied:message-1",
    );
  });
});
