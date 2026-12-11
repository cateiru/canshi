import { InquiryIcon } from "@canshi/shared/ui/RecordIcons";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { TbPencil } from "react-icons/tb";
import { Breadcrumb, ButtonLink, Heading } from "@/components/ui";
import { requireUser } from "@/features/auth/presentation/session";
import { inquiryClosure } from "@/features/inquiries/domain/inquiry";
import {
  INQUIRIES_PATH,
  INQUIRY_REPLY_FORM_ID,
} from "@/features/inquiries/domain/inquiryNotification";
import { INQUIRY_STATUS_LABEL } from "@/features/inquiries/domain/labels";
import { getInquiryForUser } from "@/features/inquiries/infrastructure/queries";
import {
  closeInquiryAction,
  sendInquiryReplyAction,
} from "@/features/inquiries/presentation/actions";
import { InquiryCloseActions } from "@/features/inquiries/presentation/InquiryCloseActions";
import { InquiryConversation } from "@/features/inquiries/presentation/InquiryConversation";
import { InquiryReplyForm } from "@/features/inquiries/presentation/InquiryReplyForm";
import { InquiryStatusBadge } from "@/features/inquiries/presentation/InquiryStatusBadge";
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
 * やりとりを続けているあいだは、解決済み・クローズにして終えられる。終えた後は続きの代わりに、
 * 新しくお問い合わせする案内を出す。本人のお問い合わせでなければ 404 にする
 */
export default async function InquiryPage({ params }: InquiryPageProps) {
  const { inquiryId } = await params;
  const user = await requireUser();
  const detail = await getInquiryForUser(inquiryId, user.id);
  if (!detail) {
    notFound();
  }
  const { inquiry, messages } = detail;
  const closure = inquiryClosure(inquiry);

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
          <InquiryStatusBadge inquiry={inquiry} />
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
        <InquiryConversation messages={messages} closure={closure} />
      </section>

      {closure ? (
        // 通知の「返信する」（#reply）で開いても、続きを送れないことが分かるよう、同じ位置に案内を出す
        <Surface
          title="続きは送れません"
          titleId={INQUIRY_REPLY_FORM_ID}
          gap="md"
        >
          <p>
            このお問い合わせは{INQUIRY_STATUS_LABEL[closure.status]}
            のため、続きは送れません。別のご用件や、同じことでまた困ったときは、新しくお問い合わせしてください。
          </p>
          <div>
            <ButtonLink href={INQUIRIES_PATH} leftIcon={TbPencil}>
              新しくお問い合わせする
            </ButtonLink>
          </div>
        </Surface>
      ) : (
        <>
          <Surface title="続きを送る" titleId={INQUIRY_REPLY_FORM_ID} gap="md">
            <p className={styles.note}>
              CANSHI からの返信は通知でお知らせします。
            </p>
            <InquiryReplyForm
              action={sendInquiryReplyAction.bind(null, inquiry.id)}
            />
          </Surface>

          <Surface title="お問い合わせを終える" gap="md">
            <p className={styles.note}>
              困りごとが解決したら「解決済みにする」、解決していなくてもやりとりを終えたいとき（必要がなくなったときなど）は「クローズする」を押してください。終えると続きを送れなくなり、元には戻せません。
            </p>
            <InquiryCloseActions
              action={closeInquiryAction.bind(null, inquiry.id)}
            />
          </Surface>
        </>
      )}
    </main>
  );
}
