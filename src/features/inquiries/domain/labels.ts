import { type InquiryMessageSender, MAX_AWAITING_INQUIRIES } from "./inquiry";

/** お問い合わせの会話で、メッセージを送った側として表示する名前 */
export const INQUIRY_SENDER_LABEL: Record<InquiryMessageSender, string> = {
  user: "あなた",
  admin: "CANSHI",
};

/** お問い合わせの状態のバッジ */
export const INQUIRY_STATUS_LABEL = {
  awaiting: "返信待ち",
  replied: "返信あり",
} as const;

/** 返信を待っているお問い合わせが上限に達していて、新しく送れないときの案内 */
export const AWAITING_INQUIRIES_LIMIT_MESSAGE = `返信を待っているお問い合わせが${MAX_AWAITING_INQUIRIES}件あります。返信が届いてから、新しくお問い合わせしてください（続きは、それぞれのお問い合わせから送れます）。`;

/** 解決済み・クローズにしたお問い合わせに、続きを送ろうとしたときの案内 */
export const CLOSED_INQUIRY_MESSAGE =
  "解決済み・クローズにしたお問い合わせには、続きを送れません。別のご用件は、新しくお問い合わせしてください。";
