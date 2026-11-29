import { Badge, NavCard } from "@/components/ui";
import { formatTimestampJst } from "@/features/shared/datetime";
import { isAwaitingReply } from "../domain/inquiry";
import { inquiryPath } from "../domain/inquiryNotification";
import { INQUIRY_STATUS_LABEL } from "../domain/labels";
import type { InquirySummary } from "../infrastructure/queries";
import styles from "./InquiryList.module.css";

type InquiryListProps = {
  inquiries: InquirySummary[];
};

/**
 * これまでのお問い合わせの一覧。内容（最初のメッセージの先頭）・状態・最後のやりとりの日時を並べ、
 * 押すと会話のページを開く
 */
export function InquiryList({ inquiries }: InquiryListProps) {
  return (
    <ul className={styles.list}>
      {inquiries.map((inquiry) => {
        const awaiting = isAwaitingReply(inquiry);
        return (
          <li key={inquiry.id}>
            <NavCard
              href={inquiryPath(inquiry.id)}
              title={<span className={styles.summary}>{inquiry.summary}</span>}
              titleAs="h3"
              description={
                <span className={styles.meta}>
                  <Badge color={awaiting ? "info" : "success"}>
                    {awaiting
                      ? INQUIRY_STATUS_LABEL.awaiting
                      : INQUIRY_STATUS_LABEL.replied}
                  </Badge>
                  <span>
                    最後のやりとり：
                    <time dateTime={inquiry.lastMessageAt.toISOString()}>
                      {formatTimestampJst(inquiry.lastMessageAt)}
                    </time>
                  </span>
                </span>
              }
            />
          </li>
        );
      })}
    </ul>
  );
}
