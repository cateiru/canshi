import type {
  Inquiry,
  InquiryClosedStatus,
  InquiryMessage,
  InquiryMessageSender,
  InquiryStatus,
} from "@/db/schema";

export {
  INQUIRY_CLOSED_STATUSES,
  INQUIRY_STATUSES,
} from "@/db/schema";
/**
 * お問い合わせ（エンティティ）。ログイン中のユーザーが運営に送る会話のまとまりで、メッセージ
 * （`InquiryMessage`）を送った順に持つ。運営は管理画面（`packages/admin`）から返信する。
 * ユーザーと運営のどちらも、会話を解決済み・クローズにして終えられる（終えた後は戻せない）
 */
export type {
  Inquiry,
  InquiryClosedStatus,
  InquiryMessage,
  InquiryMessageSender,
  InquiryStatus,
};

/**
 * 1 人のユーザーが同時に持てる、運営の返信を待っているお問い合わせの数の上限。運営が対応しきれない
 * ほど送られないようにする。返信を待っているお問い合わせへの続きのメッセージと、解決済み・クローズにした
 * お問い合わせは数えない
 */
export const MAX_AWAITING_INQUIRIES = 10;

/** 会話を終えた（解決済み・クローズにした）か。終えたお問い合わせには、続きも返信も送れない */
export function isInquiryClosed(inquiry: Pick<Inquiry, "status">): boolean {
  return inquiry.status !== "open";
}

/**
 * 運営の返信を待っているか（やりとりを続けていて、最後のメッセージをユーザーが送ったか）
 */
export function isAwaitingReply(
  inquiry: Pick<Inquiry, "status" | "lastMessageSender">,
): boolean {
  return !isInquiryClosed(inquiry) && inquiry.lastMessageSender === "user";
}
