import { NavCard } from "@/components/ui";
import { formatTimestampJst } from "@/features/shared/datetime";
import { inquiryPath } from "../domain/inquiryNotification";
import type { InquirySummary } from "../infrastructure/queries";
import styles from "./InquiryList.module.css";
import { InquiryStatusBadge } from "./InquiryStatusBadge";

type InquiryListProps = {
  inquiries: InquirySummary[];
};

/**
 * これまでのお問い合わせの一覧。内容（最初のメッセージの先頭）・状態（返信待ち・返信あり・解決済み・
 * クローズ）・最後のやりとりの日時を並べ、
 * 押すと会話のページを開く
 */
export function InquiryList({ inquiries }: InquiryListProps) {
  return (
    <ul className={styles.list}>
      {inquiries.map((inquiry) => (
        <li key={inquiry.id}>
          <NavCard
            href={inquiryPath(inquiry.id)}
            title={<span className={styles.summary}>{inquiry.summary}</span>}
            titleAs="h3"
            description={
              <span className={styles.meta}>
                <InquiryStatusBadge inquiry={inquiry} />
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
      ))}
    </ul>
  );
}
