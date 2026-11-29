import { InquiryIcon } from "@canshi/shared/ui/RecordIcons";
import type { Metadata } from "next";
import { TbMailOff } from "react-icons/tb";
import {
  Breadcrumb,
  Heading,
  Pagination,
  RecordEmptyState,
} from "@/components/ui";
import { requireUser } from "@/features/auth/presentation/session";
import { INQUIRIES_PATH } from "@/features/inquiries/domain/inquiryNotification";
import { listInquiriesForUser } from "@/features/inquiries/infrastructure/queries";
import { createInquiryAction } from "@/features/inquiries/presentation/actions";
import { InquiryCreateForm } from "@/features/inquiries/presentation/InquiryCreateForm";
import { InquiryList } from "@/features/inquiries/presentation/InquiryList";
import {
  buildPageHref,
  paginate,
  parsePageParam,
} from "@/features/shared/pagination";
import { RecordPageHeading } from "@/features/shared/RecordPageHeading";
import { Surface } from "@/features/shared/Surface";
import styles from "./page.module.css";

export const metadata: Metadata = {
  title: "お問い合わせ",
};

export const dynamic = "force-dynamic";

type ContactPageProps = {
  searchParams: Promise<{ page?: string | string[] }>;
};

/**
 * お問い合わせのページ。新しくお問い合わせするフォームと、これまでのお問い合わせの一覧を表示する。
 * 内容を書く欄だけを置き、メールアドレスなどは聞かない（ログイン中のユーザーのお問い合わせにする）
 */
export default async function ContactPage({ searchParams }: ContactPageProps) {
  const { page: pageParam } = await searchParams;
  const user = await requireUser();
  const inquiries = await listInquiriesForUser(user.id);
  const { items, page, totalPages } = paginate(
    inquiries,
    parsePageParam(pageParam),
  );

  return (
    <main className={styles.main}>
      <Breadcrumb
        items={[
          { label: "トップ", href: "/home" },
          { label: "設定", href: "/settings" },
          { label: "お問い合わせ" },
        ]}
      />

      <header className={styles.header}>
        <RecordPageHeading icon={InquiryIcon}>お問い合わせ</RecordPageHeading>
        <p className={styles.description}>
          アプリの使い方で困っていること、気づいた不具合、ほしい機能などを
          CANSHI に送れます。返信は通知でお知らせします。
        </p>
      </header>

      <Surface
        title="新しくお問い合わせする"
        titleId="new-inquiry-heading"
        gap="md"
      >
        <InquiryCreateForm action={createInquiryAction} />
      </Surface>

      <section aria-labelledby="inquiries-heading" className={styles.section}>
        <Heading level={2} size="md" id="inquiries-heading">
          これまでのお問い合わせ
        </Heading>
        {items.length === 0 ? (
          <RecordEmptyState icon={TbMailOff}>
            まだお問い合わせはありません。
          </RecordEmptyState>
        ) : (
          <InquiryList inquiries={items} />
        )}
        <Pagination
          page={page}
          totalPages={totalPages}
          getHref={(target) => buildPageHref(INQUIRIES_PATH, target)}
        />
      </section>
    </main>
  );
}
