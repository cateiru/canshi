import { NavCard } from "@/components/ui";
import { inquiryPath } from "@/domain/inquiries/inquiryNotification";
import { fromGraphqlEnum } from "@/features/graphql/presentation/enumValues";
import { formatTimestampJst } from "@/features/shared/datetime";
import styles from "./InquiryList.module.css";
import { InquiryStatusBadge } from "./InquiryStatusBadge";
import type { InquirySummaryFieldsFragment } from "./inquiries.generated";

type InquiryListProps = {
  inquiries: InquirySummaryFieldsFragment[];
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
                <InquiryStatusBadge status={fromGraphqlEnum(inquiry.status)} />
                <span>
                  最後のやりとり：
                  <time dateTime={inquiry.lastMessageAt}>
                    {formatTimestampJst(new Date(inquiry.lastMessageAt))}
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
