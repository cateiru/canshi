import type {
  Inquiry,
  InquiryMessage,
  InquiryMessageSender,
} from "@/db/schema";

/**
 * お問い合わせ（エンティティ）。ログイン中のユーザーが運営に送る会話のまとまりで、メッセージ
 * （`InquiryMessage`）を送った順に持つ。運営は管理画面（`packages/admin`）から返信する
 */
export type { Inquiry, InquiryMessage, InquiryMessageSender };

/**
 * 1 人のユーザーが同時に持てる、運営の返信を待っているお問い合わせの数の上限。運営が対応しきれない
 * ほど送られないようにする。返信を待っているお問い合わせへの続きのメッセージは数えない
 */
export const MAX_AWAITING_INQUIRIES = 10;

/** 運営の返信を待っているか（最後のメッセージをユーザーが送ったか） */
export function isAwaitingReply(
  inquiry: Pick<Inquiry, "lastMessageSender">,
): boolean {
  return inquiry.lastMessageSender === "user";
}
