"use client";

import { InquiryIcon } from "@canshi/shared/ui/RecordIcons";
import { TbMailOff } from "react-icons/tb";
import { Alert, Breadcrumb, Heading, RecordEmptyState } from "@/components/ui";
import {
  CATALOG_REQUEST_CONTACT_PARAM,
  catalogRequestInquiryBody,
  parseCatalogRequestContactParam,
  toCatalogSearchQuery,
} from "@/features/catalog-food-products/domain/catalogRequest";
import type { CursorPage } from "@/features/graphql/presentation/client/cursorPage";
import { GraphqlPagination } from "@/features/graphql/presentation/client/GraphqlPagination";
import { GraphqlQueryFallback } from "@/features/graphql/presentation/client/GraphqlQueryFallback";
import { useGraphqlMutation } from "@/features/graphql/presentation/client/useGraphqlMutation";
import { useGraphqlQuery } from "@/features/graphql/presentation/client/useGraphqlQuery";
import { RecordPageHeading } from "@/features/shared/RecordPageHeading";
import { Surface } from "@/features/shared/Surface";
import { INQUIRIES_PATH, inquiryPath } from "../domain/inquiryNotification";
import styles from "./InquiriesPage.module.css";
import { InquiryCreateForm } from "./InquiryCreateForm";
import { InquiryList } from "./InquiryList";
import {
  CreateInquiryDocument,
  InquiriesPageDocument,
} from "./inquiries.generated";
import { submitInquiryMessage } from "./submitInquiryMessage";

type InquiriesPageProps = {
  /** 共通のごはん商品のリクエストの検索条件（URL の `CATALOG_REQUEST_CONTACT_PARAM`） */
  catalogRequestParam?: string | string[];
  /** URL で指定した、一覧の位置 */
  page: CursorPage;
};

/**
 * お問い合わせのページ。新しくお問い合わせするフォームと、これまでのお問い合わせの一覧を表示する。
 * 内容を書く欄だけを置き、メールアドレスなどは聞かない（ログイン中のユーザーのお問い合わせにする）。
 * 共通のごはん商品の検索から開いたときは、リクエストの本文を検索条件から作って入れておく
 */
export function InquiriesPage({
  catalogRequestParam,
  page,
}: InquiriesPageProps) {
  const query = useGraphqlQuery(InquiriesPageDocument, { ...page });
  const createInquiry = useGraphqlMutation(CreateInquiryDocument);
  const inquiries =
    query.status === "success"
      ? query.data.viewer.inquiries.edges.map(({ node }) => node)
      : [];

  const catalogRequest = parseCatalogRequestContactParam(catalogRequestParam);
  const defaultBody = catalogRequest
    ? catalogRequestInquiryBody(catalogRequest)
    : undefined;
  // これまでのお問い合わせのページを移っても、リクエストの本文（書き足した内容）が消えないよう、
  // 検索条件を引き継ぐ
  const basePath = catalogRequest
    ? `${INQUIRIES_PATH}?${new URLSearchParams({
        [CATALOG_REQUEST_CONTACT_PARAM]: toCatalogSearchQuery(catalogRequest),
      })}`
    : INQUIRIES_PATH;

  return (
    <main className={styles.main}>
      <Breadcrumb
        items={[
          { label: "トップ", href: "/cats" },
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
          action={(formData) =>
            submitInquiryMessage(formData, async (input) => {
              const { inquiry } = (await createInquiry({ input }))
                .createInquiry;
              return { redirectTo: inquiryPath(inquiry.id) };
            })
          }
          defaultBody={defaultBody}
        />
      </Surface>

      <section aria-labelledby="inquiries-heading" className={styles.section}>
        <Heading level={2} size="md" id="inquiries-heading">
          これまでのお問い合わせ
        </Heading>
        {query.status === "success" ? (
          <>
            {inquiries.length > 0 ? (
              <InquiryList inquiries={inquiries} />
            ) : query.variables.after || query.variables.before ? null : (
              <RecordEmptyState icon={TbMailOff}>
                まだお問い合わせはありません。
              </RecordEmptyState>
            )}
            <GraphqlPagination
              basePath={basePath}
              page={page}
              count={inquiries.length}
              pageInfo={query.data.viewer.inquiries.pageInfo}
              isPrevious={query.isPrevious}
            />
          </>
        ) : (
          <GraphqlQueryFallback query={query} />
        )}
      </section>
    </main>
  );
}
