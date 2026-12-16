import { InquiryIcon } from "@canshi/shared/ui/RecordIcons";
import type { Metadata } from "next";
import { TbMailOff } from "react-icons/tb";
import {
  Alert,
  Breadcrumb,
  Heading,
  Pagination,
  RecordEmptyState,
} from "@/components/ui";
import { requireUser } from "@/features/auth/presentation/session";
import {
  CATALOG_REQUEST_CONTACT_PARAM,
  catalogRequestInquiryBody,
  parseCatalogRequestContactParam,
  toCatalogSearchQuery,
} from "@/features/catalog-food-products/domain/catalogRequest";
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
  // 一覧のページ（`page`）と、共通のごはん商品のリクエストの検索条件（`CATALOG_REQUEST_CONTACT_PARAM`）
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

/**
 * お問い合わせのページ。新しくお問い合わせするフォームと、これまでのお問い合わせの一覧を表示する。
 * 内容を書く欄だけを置き、メールアドレスなどは聞かない（ログイン中のユーザーのお問い合わせにする）。
 * 共通のごはん商品の検索から開いたときは、リクエストの本文を検索条件から作って入れておく
 */
export default async function ContactPage({ searchParams }: ContactPageProps) {
  const params = await searchParams;
  const user = await requireUser();
  const catalogRequest = parseCatalogRequestContactParam(
    params[CATALOG_REQUEST_CONTACT_PARAM],
  );
  const defaultBody = catalogRequest
    ? catalogRequestInquiryBody(catalogRequest)
    : undefined;
  // これまでのお問い合わせのページを移っても、リクエストの本文（書き足した内容）が消えないよう、
  // 検索条件を引き継ぐ
  const pageParams = catalogRequest
    ? { [CATALOG_REQUEST_CONTACT_PARAM]: toCatalogSearchQuery(catalogRequest) }
    : undefined;
  const inquiries = await listInquiriesForUser(user.id);
  const { items, page, totalPages } = paginate(
    inquiries,
    parsePageParam(params.page),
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
        {catalogRequest ? (
          <Alert>
            共通のごはん商品の検索で見つからなかった条件を、お問い合わせ内容に入れました。そのまま「送信する」を押すと、追加をリクエストできます。商品名やメーカー名がわかるときは、書き足してください。
          </Alert>
        ) : null}
        <InquiryCreateForm
          // 別の条件のリクエストを開き直したときに、入力欄を作り直す
          key={defaultBody}
          action={createInquiryAction}
          defaultBody={defaultBody}
        />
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
          getHref={(target) =>
            buildPageHref(INQUIRIES_PATH, target, pageParams)
          }
        />
      </section>
    </main>
  );
}
