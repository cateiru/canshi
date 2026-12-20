import { INQUIRY_MESSAGE_MAX_LENGTH } from "../models";
import { isUuid } from "../uuid";

/**
 * お問い合わせへの返信の入力（`POST /api/inquiries/:inquiryId/replies` の JSON）を読む。
 * 画面（返信のフォーム）とサーバーの両方で使うため、D1・Drizzle・Workers の型に依存させない
 */

export type ParsedInquiryReply =
  | { ok: true; messageId: string; body: string }
  | { ok: false; error: string };

/** 返信の本文の誤り。メインアプリのお問い合わせの入力の規則（`inquiryMessageFormSchema`）と同じ文言にする */
export function inquiryReplyBodyError(body: string): string | null {
  const trimmed = body.trim();
  if (trimmed.length === 0) {
    return "内容を入力してください";
  }
  if (trimmed.length > INQUIRY_MESSAGE_MAX_LENGTH) {
    return `内容は${INQUIRY_MESSAGE_MAX_LENGTH}文字以内で入力してください`;
  }
  return null;
}

export function parseInquiryReply(value: unknown): ParsedInquiryReply {
  const { messageId, body } =
    typeof value === "object" && value !== null
      ? (value as Record<string, unknown>)
      : {};
  if (!isUuid(messageId)) {
    return { ok: false, error: "返信の ID が正しくありません" };
  }
  if (typeof body !== "string") {
    return { ok: false, error: "内容を入力してください" };
  }
  const error = inquiryReplyBodyError(body);
  return error
    ? { ok: false, error }
    : { ok: true, messageId: messageId.toLowerCase(), body: body.trim() };
}
