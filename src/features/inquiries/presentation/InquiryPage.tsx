"use client";

import { InquiryIcon } from "@canshi/shared/ui/RecordIcons";
import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { TbPencil } from "react-icons/tb";
import { addToast, Breadcrumb, ButtonLink, Heading } from "@/components/ui";
import { GraphqlQueryFallback } from "@/features/graphql/presentation/client/GraphqlQueryFallback";
import { GraphqlRequestError } from "@/features/graphql/presentation/client/request";
import { useGraphqlAction } from "@/features/graphql/presentation/client/useGraphqlAction";
import { useGraphqlMutation } from "@/features/graphql/presentation/client/useGraphqlMutation";
import { useGraphqlQuery } from "@/features/graphql/presentation/client/useGraphqlQuery";
import {
  fromGraphqlEnum,
  toGraphqlEnum,
} from "@/features/graphql/presentation/enumValues";
import { formatTimestampJst } from "@/features/shared/datetime";
import { RecordPageHeading } from "@/features/shared/RecordPageHeading";
import { Surface } from "@/features/shared/Surface";
import { inquiryClosure } from "../domain/inquiry";
import {
  INQUIRIES_PATH,
  INQUIRY_REPLY_FORM_ID,
} from "../domain/inquiryNotification";
import { INQUIRY_STATUS_LABEL } from "../domain/labels";
import { InquiryCloseActions } from "./InquiryCloseActions";
import { InquiryConversation } from "./InquiryConversation";
import styles from "./InquiryPage.module.css";
import { InquiryReplyForm } from "./InquiryReplyForm";
import { InquiryStatusBadge } from "./InquiryStatusBadge";
import {
  CloseInquiryDocument,
  InquiryPageDocument,
  SendInquiryMessageDocument,
} from "./inquiries.generated";
import { submitInquiryMessage } from "./submitInquiryMessage";

/**
 * お問い合わせの会話のページ。お問い合わせの一覧や運営の返信の通知から開き、続きを送れる。
 * やりとりを続けているあいだは、解決済み・クローズにして終えられる。終えた後は続きの代わりに、
 * 新しくお問い合わせする案内を出す
 */
export function InquiryPage({ id }: { id: string }) {
  const router = useRouter();
  const query = useGraphqlQuery(InquiryPageDocument, { id });
  const sendMessage = useGraphqlMutation(SendInquiryMessageDocument);
  const closeInquiry = useGraphqlAction(CloseInquiryDocument, query.reload);
  useScrollToReplyForm(query.status === "success");

  if (query.status !== "success") {
    return (
      <main className={styles.main}>
        <GraphqlQueryFallback query={query} />
      </main>
    );
  }

  const sendReply = async (input: { body: string }) => {
    try {
      await sendMessage({ id, input });
    } catch (error) {
      if (error instanceof GraphqlRequestError && error.code === "CONFLICT") {
        // 開いている間に運営が終えていた。読み直すとフォームはなくなるため、トーストで伝える
        addToast({ title: error.message, color: "error" });
        await query.reload();
      }
      throw error;
    }
    // 返信の通知が完了になるため、サーバーで作るヘッダーの件数も読み直す
    router.refresh();
    return {};
  };

  const { inquiry } = query.data;
  const createdAt = formatTimestampJst(new Date(inquiry.createdAt));
  const status = fromGraphqlEnum(inquiry.status);
  const closure = inquiryClosure({
    status,
    closedBy: inquiry.closedBy && fromGraphqlEnum(inquiry.closedBy),
    closedAt: inquiry.closedAt ? new Date(inquiry.closedAt) : null,
  });

  return (
    <main className={styles.main}>
      <Breadcrumb
        items={[
          { label: "トップ", href: "/cats" },
          { label: "設定", href: "/settings" },
          { label: "お問い合わせ", href: INQUIRIES_PATH },
          { label: createdAt },
        ]}
      />

      <header className={styles.header}>
        <RecordPageHeading icon={InquiryIcon}>お問い合わせ</RecordPageHeading>
        <p className={styles.summary}>
          <InquiryStatusBadge status={status} />
          <span>
            <time dateTime={inquiry.createdAt}>{createdAt}</time>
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
        <InquiryConversation
          messages={inquiry.messages.map(({ sender, sentAt, ...message }) => ({
            ...message,
            sender: fromGraphqlEnum(sender),
            sentAt: new Date(sentAt),
          }))}
          closure={closure}
        />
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
              action={(formData) => submitInquiryMessage(formData, sendReply)}
            />
          </Surface>

          <Surface title="お問い合わせを終える" gap="md">
            <p className={styles.note}>
              困りごとが解決したら「解決済みにする」、解決していなくてもやりとりを終えたいとき（必要がなくなったときなど）は「クローズする」を押してください。終えると続きを送れなくなり、元には戻せません。
            </p>
            <InquiryCloseActions
              action={(status) =>
                closeInquiry({ id, status: toGraphqlEnum(status) })
              }
            />
          </Surface>
        </>
      )}
    </main>
  );
}

/**
 * 通知の「返信する」（`#reply`）から開いたら、続きを送る欄まで送る。ブラウザは、欄を読み終わる前に
 * 探して見つけられないため、出てから自分で送る
 */
function useScrollToReplyForm(isReady: boolean) {
  useEffect(() => {
    if (isReady && window.location.hash === `#${INQUIRY_REPLY_FORM_ID}`) {
      document.getElementById(INQUIRY_REPLY_FORM_ID)?.scrollIntoView();
    }
  }, [isReady]);
}
