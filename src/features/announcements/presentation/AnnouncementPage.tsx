"use client";

import { NotificationSettingsIcon } from "@canshi/shared/ui/RecordIcons";
import { Breadcrumb } from "@/components/ui";
import { GraphqlQueryFallback } from "@/features/graphql/presentation/client/GraphqlQueryFallback";
import { useGraphqlQuery } from "@/features/graphql/presentation/client/useGraphqlQuery";
import { notFound } from "@/features/navigation/router";
import { formatTimestampJst } from "@/features/shared/datetime";
import { PageTitle } from "@/features/shared/PageTitle";
import { RecordPageHeading } from "@/features/shared/RecordPageHeading";
import { Surface } from "@/features/shared/Surface";
import { AnnouncementBody } from "./AnnouncementBody";
import styles from "./AnnouncementPage.module.css";
import { AnnouncementPageDocument } from "./announcements.generated";

/**
 * 運営からのお知らせの詳細。通知センター・プッシュ通知・メールの通知（`announcement`）から開く。
 * すべてのユーザーに送る内容のため、ログインしていれば、送った後に登録したユーザーも読める
 */
export function AnnouncementPage({ id }: { id: string }) {
  const query = useGraphqlQuery(AnnouncementPageDocument, { id });

  if (query.status !== "success") {
    return (
      <main className={styles.main}>
        <GraphqlQueryFallback query={query} />
      </main>
    );
  }
  const { announcement } = query.data;
  if (!announcement) {
    notFound();
  }

  return (
    <main className={styles.main}>
      <PageTitle>{announcement.title}</PageTitle>
      <Breadcrumb
        items={[
          { label: "トップ", href: "/cats" },
          { label: "通知センター", href: "/notifications" },
          { label: "お知らせ" },
        ]}
      />

      <header className={styles.header}>
        <RecordPageHeading icon={NotificationSettingsIcon}>
          {announcement.title}
        </RecordPageHeading>
        <p className={styles.sentAt}>
          CANSHI からのお知らせ
          <time dateTime={announcement.sentAt}>
            {formatTimestampJst(new Date(announcement.sentAt))}
          </time>
        </p>
      </header>

      <Surface>
        <AnnouncementBody body={announcement.body} />
      </Surface>
    </main>
  );
}
