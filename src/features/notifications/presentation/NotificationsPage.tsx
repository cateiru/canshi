"use client";

import { Breadcrumb, FilterTabs, Tabs } from "@/components/ui";
import type { CursorPage } from "@/features/graphql/presentation/client/cursorPage";
import { GraphqlPagination } from "@/features/graphql/presentation/client/GraphqlPagination";
import { GraphqlQueryFallback } from "@/features/graphql/presentation/client/GraphqlQueryFallback";
import { useGraphqlQuery } from "@/features/graphql/presentation/client/useGraphqlQuery";
import { MarkNotificationsRead } from "./MarkNotificationsRead";
import { NotificationList } from "./NotificationList";
import styles from "./NotificationsPage.module.css";
import { NotificationsPageDocument } from "./notifications.generated";

type NotificationsPageProps = {
  /** 絞り込む猫。なければすべて */
  catId?: string;
  /** URL で指定した、未対応の一覧の位置 */
  page: CursorPage;
};

function notificationsHref(catId?: string | null) {
  return catId
    ? `/notifications?${new URLSearchParams({ catId })}`
    : "/notifications";
}

/** 通知センター。開くと、スケジュール実行を待たずに最新の通知が作られる（`pendingNotifications`） */
export function NotificationsPage({ catId, page }: NotificationsPageProps) {
  const query = useGraphqlQuery(NotificationsPageDocument, { catId, ...page });

  if (query.status !== "success") {
    return (
      <main className={styles.main}>
        <GraphqlQueryFallback query={query} />
      </main>
    );
  }
  const { viewer, cats } = query.data;
  const { pendingNotifications, resolvedNotifications } = viewer;
  const pending = pendingNotifications.edges.map(({ node }) => node);
  const resolved = resolvedNotifications.edges.map(({ node }) => node);
  const { after, before } = query.variables;
  // 指定した位置に通知がなくなっていたら、先頭のページへ移る（`GraphqlPagination`）
  const isGone = pending.length === 0 && Boolean(after || before);

  return (
    <main className={styles.main} aria-busy={query.isPrevious || undefined}>
      <MarkNotificationsRead
        ids={pending.filter(({ isRead }) => !isRead).map(({ id }) => id)}
      />
      <Breadcrumb
        items={[{ label: "トップ", href: "/cats" }, { label: "通知センター" }]}
      />

      <h1>通知センター</h1>

      <FilterTabs
        aria-label="ねこで絞り込む"
        selectedKey={catId ?? ""}
        items={[
          { key: "", href: notificationsHref(), label: "すべて" },
          ...cats.map((cat) => ({
            key: cat.id,
            href: notificationsHref(cat.id),
            label: cat.name,
          })),
        ]}
      />

      <Tabs
        items={[
          {
            id: "pending",
            label: `未対応（${pendingNotifications.totalCount}）`,
            content: (
              <>
                {isGone ? null : (
                  <NotificationList
                    notifications={pending}
                    mode="pending"
                    emptyMessage="未対応の通知はありません。"
                    reload={query.reload}
                  />
                )}
                <GraphqlPagination
                  basePath={notificationsHref(query.variables.catId)}
                  page={page}
                  count={pending.length}
                  pageInfo={pendingNotifications.pageInfo}
                  isPrevious={query.isPrevious}
                />
              </>
            ),
          },
          {
            id: "resolved",
            label: "対応済み",
            content: (
              <NotificationList
                notifications={resolved}
                mode="resolved"
                emptyMessage="対応済みの通知はありません。"
                reload={query.reload}
              />
            ),
          },
        ]}
      />
    </main>
  );
}
