import { NotificationSettingsIcon } from "@canshi/shared/ui/RecordIcons";
import { Breadcrumb } from "@/components/ui";
import { GraphqlQueryFallback } from "@/presentation/graphql/client/GraphqlQueryFallback";
import { useGraphqlQuery } from "@/presentation/graphql/client/useGraphqlQuery";
import { notFound } from "@/presentation/navigation/router";
import { PageTitle } from "@/presentation/shared/PageTitle";
import { RecordPageHeading } from "@/presentation/shared/RecordPageHeading";
import { Surface } from "@/presentation/shared/Surface";
import { formatTimestampJst } from "@/shared/datetime";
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
