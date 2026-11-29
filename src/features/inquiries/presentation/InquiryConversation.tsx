import { RecordCard } from "@/components/ui";
import { formatTimestampJst } from "@/features/shared/datetime";
import type { InquiryMessage } from "../domain/inquiry";
import { INQUIRY_SENDER_LABEL } from "../domain/labels";
import styles from "./InquiryConversation.module.css";

type InquiryConversationProps = {
  messages: Pick<InquiryMessage, "id" | "sender" | "body" | "createdAt">[];
};

/**
 * お問い合わせの会話。メッセージを送った順に並べ、運営（CANSHI）の返信は背景の色を変えて
 * ユーザーのメッセージと見分けられるようにする
 */
export function InquiryConversation({ messages }: InquiryConversationProps) {
  return (
    <ol className={styles.list}>
      {messages.map((message) => {
        const sender = INQUIRY_SENDER_LABEL[message.sender];
        const sentAt = formatTimestampJst(message.createdAt);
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
                <time dateTime={message.createdAt.toISOString()}>{sentAt}</time>
              </p>
              <p className={styles.body}>{message.body}</p>
            </RecordCard>
          </li>
        );
      })}
    </ol>
  );
}
