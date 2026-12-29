import { TbCircleCheck } from "react-icons/tb";
import { RecordCard } from "@/components/ui";
import type {
  InquiryClosure,
  InquiryMessageSender,
} from "@/domain/inquiries/inquiry";
import {
  INQUIRY_SENDER_LABEL,
  inquiryClosedDescription,
} from "@/domain/inquiries/labels";
import { formatTimestampJst } from "@/features/shared/datetime";
import styles from "./InquiryConversation.module.css";

type InquiryConversationProps = {
  messages: {
    id: string;
    sender: InquiryMessageSender;
    body: string;
    sentAt: Date;
  }[];
  /** お問い合わせを終えていれば、終えたこと。会話の最後に、いつ誰が終えたかを出す */
  closure?: InquiryClosure | null;
};

/**
 * お問い合わせの会話。メッセージを送った順に並べ、運営（CANSHI）の返信は背景の色を変えて
 * ユーザーのメッセージと見分けられるようにする。終えたお問い合わせは、最後に終えたことを添える
 */
export function InquiryConversation({
  messages,
  closure,
}: InquiryConversationProps) {
  return (
    <ol className={styles.list}>
      {messages.map((message) => {
        const sender = INQUIRY_SENDER_LABEL[message.sender];
        const sentAt = formatTimestampJst(message.sentAt);
        return (
          <li key={message.id}>
            <RecordCard
              className={
                message.sender === "admin" ? styles.adminMessage : undefined
              }
              aria-label={`${sender}が${sentAt}に送ったメッセージ`}
            >
              <p className={styles.meta}>
                <span className={styles.sender}>{sender}</span>
                <time dateTime={message.sentAt.toISOString()}>{sentAt}</time>
              </p>
              <p className={styles.body}>{message.body}</p>
            </RecordCard>
          </li>
        );
      })}
      {closure ? (
        <li className={styles.closure}>
          <TbCircleCheck aria-hidden className={styles.closureIcon} />
          <p>
            <time dateTime={closure.closedAt.toISOString()}>
              {formatTimestampJst(closure.closedAt)}
            </time>
            に{inquiryClosedDescription(closure.status, closure.closedBy)}
          </p>
        </li>
      ) : null}
    </ol>
  );
}
