import { InquiryIcon } from "@canshi/shared/ui/RecordIcons";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Badge, Breadcrumb, Heading } from "@/components/ui";
import { requireUser } from "@/features/auth/presentation/session";
import { isAwaitingReply } from "@/features/inquiries/domain/inquiry";
import {
  INQUIRIES_PATH,
  INQUIRY_REPLY_FORM_ID,
} from "@/features/inquiries/domain/inquiryNotification";
import { INQUIRY_STATUS_LABEL } from "@/features/inquiries/domain/labels";
import { getInquiryForUser } from "@/features/inquiries/infrastructure/queries";
import { sendInquiryReplyAction } from "@/features/inquiries/presentation/actions";
import { InquiryConversation } from "@/features/inquiries/presentation/InquiryConversation";
import { InquiryReplyForm } from "@/features/inquiries/presentation/InquiryReplyForm";
import { formatTimestampJst } from "@/features/shared/datetime";
import { RecordPageHeading } from "@/features/shared/RecordPageHeading";
import { Surface } from "@/features/shared/Surface";
import styles from "./page.module.css";

export const metadata: Metadata = {
  title: "お問い合わせ",
};

export const dynamic = "force-dynamic";

type InquiryPageProps = {
  params: Promise<{ inquiryId: string }>;
};

/**
 * お問い合わせの会話のページ。お問い合わせの一覧や運営の返信の通知から開き、続きを送れる。
 * 本人のお問い合わせでなければ 404 にする
 */
export default async function InquiryPage({ params }: InquiryPageProps) {
  const { inquiryId } = await params;
  const user = await requireUser();
  const detail = await getInquiryForUser(inquiryId, user.id);
  if (!detail) {
    notFound();
  }
  const { inquiry, messages } = detail;
  const awaiting = isAwaitingReply(inquiry);

  return (
    <main className={styles.main}>
      <Breadcrumb
        items={[
          { label: "トップ", href: "/home" },
          { label: "設定", href: "/settings" },
          { label: "お問い合わせ", href: INQUIRIES_PATH },
          { label: formatTimestampJst(inquiry.createdAt) },
        ]}
      />

      <header className={styles.header}>
        <RecordPageHeading icon={InquiryIcon}>お問い合わせ</RecordPageHeading>
        <p className={styles.summary}>
          <Badge color={awaiting ? "info" : "success"}>
            {awaiting
              ? INQUIRY_STATUS_LABEL.awaiting
              : INQUIRY_STATUS_LABEL.replied}
          </Badge>
          <span>
            <time dateTime={inquiry.createdAt.toISOString()}>
              {formatTimestampJst(inquiry.createdAt)}
            </time>
            に送ったお問い合わせ
          </span>
        </p>
      </header>

      {/* メッセージのカードが面の色に沈まないよう、面（Surface）には入れずに並べる */}
      <section
        aria-labelledby="inquiry-messages-heading"
        className={styles.section}
      >
        <Heading level={2} size="md" id="inquiry-messages-heading">
          やりとり
        </Heading>
        <InquiryConversation messages={messages} />
      </section>

      <Surface title="続きを送る" titleId={INQUIRY_REPLY_FORM_ID} gap="md">
        <p className={styles.note}>CANSHI からの返信は通知でお知らせします。</p>
        <InquiryReplyForm
          action={sendInquiryReplyAction.bind(null, inquiry.id)}
        />
      </Surface>
    </main>
  );
}
