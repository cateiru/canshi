import type { InquiryMessageSender } from "./inquiry";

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
