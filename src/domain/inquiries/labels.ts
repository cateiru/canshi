import {
  type InquiryClosedStatus,
  type InquiryDisplayStatus,
  type InquiryMessageSender,
  MAX_AWAITING_INQUIRIES,
} from "@/domain/entity/inquiry";

/** お問い合わせの会話で、メッセージを送った側として表示する名前 */
export const INQUIRY_SENDER_LABEL: Record<InquiryMessageSender, string> = {
  user: "あなた",
  admin: "CANSHI",
};

/** お問い合わせの状態のバッジ */
export const INQUIRY_STATUS_LABEL: Record<InquiryDisplayStatus, string> = {
  awaiting: "返信待ち",
  replied: "返信あり",
  resolved: "解決済み",
  closed: "クローズ",
};

/** お問い合わせを終えた操作の名前（ボタン・確認ダイアログ・トースト） */
export const INQUIRY_CLOSE_ACTION_LABEL: Record<InquiryClosedStatus, string> = {
  resolved: "解決済みにする",
  closed: "クローズする",
};

/** お問い合わせを終えたことを伝える文言（トースト・会話の末尾） */
export const INQUIRY_CLOSED_LABEL: Record<InquiryClosedStatus, string> = {
  resolved: "解決済みにしました",
  closed: "クローズしました",
};

/** 開いている間に運営が別の状態で終えていて、終え直せなかったときの案内 */
export function inquiryAlreadyClosedMessage(
  current: InquiryClosedStatus,
): string {
  return `このお問い合わせは、すでに${INQUIRY_STATUS_LABEL[current]}になっています`;
}

/**
 * 会話の末尾に出す、お問い合わせを終えたことの説明（例：「あなたが解決済みにしました」）
 */
export function inquiryClosedDescription(
  status: InquiryClosedStatus,
  closedBy: InquiryMessageSender,
): string {
  const subject = closedBy === "user" ? "あなたが" : "CANSHI が";
  return `${subject}${INQUIRY_CLOSED_LABEL[status]}`;
}

/** 返信を待っているお問い合わせが上限に達していて、新しく送れないときの案内 */
export const AWAITING_INQUIRIES_LIMIT_MESSAGE = `返信を待っているお問い合わせが${MAX_AWAITING_INQUIRIES}件あります。返信が届いてから、新しくお問い合わせしてください（続きは、それぞれのお問い合わせから送れます）。`;

/** 解決済み・クローズにしたお問い合わせに、続きを送ろうとしたときの案内 */
export const CLOSED_INQUIRY_MESSAGE =
  "解決済み・クローズにしたお問い合わせには、続きを送れません。別のご用件は、新しくお問い合わせしてください。";
