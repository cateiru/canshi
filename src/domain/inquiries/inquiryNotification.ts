/**
 * 運営がお問い合わせに返信したときに、お問い合わせたユーザーへ送る通知（`inquiry_replied`）。
 * 通知は管理画面（`packages/admin/src/db/inquiries.ts`）が作るため、文言・URL・重複を防ぐキーは
 * 管理画面と揃える（管理画面のテストで、ここの関数と同じ値になることを確かめる）
 */

/** お問い合わせのページ（新しく送るフォームと、これまでのお問い合わせの一覧） */
export const INQUIRIES_PATH = "/contact";

/** お問い合わせの会話のページ */
export function inquiryPath(inquiryId: string): string {
  return `${INQUIRIES_PATH}/${encodeURIComponent(inquiryId)}`;
}

/** 会話のページの、続きを送るフォームの位置（通知の「返信する」で開く） */
export const INQUIRY_REPLY_FORM_ID = "reply";

/** 通知の本文に入れる、返信の先頭の文字数。長い返信は会話のページで読む */
export const INQUIRY_REPLIED_NOTIFICATION_BODY_LENGTH = 100;

/** 返信の通知の文言と URL。本文は返信の先頭で、長ければ末尾を「…」にする */
export function inquiryRepliedNotificationMessage(
  inquiryId: string,
  replyBody: string,
) {
  const characters = Array.from(replyBody.trim());
  const body =
    characters.length > INQUIRY_REPLIED_NOTIFICATION_BODY_LENGTH
      ? `${characters.slice(0, INQUIRY_REPLIED_NOTIFICATION_BODY_LENGTH).join("")}…`
      : characters.join("");
  return {
    title: "お問い合わせに返信がありました",
    body,
    url: inquiryPath(inquiryId),
  };
}

/** 通知の重複を防ぐキー。返信（メッセージ）ごとに 1 件の通知にする */
export function inquiryRepliedDedupeKey(messageId: string): string {
  return `inquiry_replied:${messageId}`;
}
