import { NotificationSettingsIcon } from "@canshi/shared/ui/RecordIcons";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { cache } from "react";
import { Breadcrumb } from "@/components/ui";
import { getAnnouncement } from "@/features/announcements/infrastructure/queries";
import { AnnouncementBody } from "@/features/announcements/presentation/AnnouncementBody";
import { requireUser } from "@/features/auth/presentation/session";
import { formatTimestampJst } from "@/features/shared/datetime";
import { RecordPageHeading } from "@/features/shared/RecordPageHeading";
import { Surface } from "@/features/shared/Surface";
import styles from "./page.module.css";

export const dynamic = "force-dynamic";

type AnnouncementPageProps = {
  params: Promise<{ announcementId: string }>;
};

/** title と本文の両方で読むため、1 回のリクエストの中では結果を使い回す */
const findAnnouncement = cache((id: string) => getAnnouncement(id));

/** title は見出しと同じく、お知らせのタイトルにする。見つからなければ付けない（ページ本体が 404 にする） */
export async function generateMetadata({
  params,
}: AnnouncementPageProps): Promise<Metadata> {
  const { announcementId } = await params;
  await requireUser();
  const announcement = await findAnnouncement(announcementId);
  return announcement ? { title: announcement.title } : {};
}

/**
 * 運営からのお知らせの詳細。通知センター・プッシュ通知・メールの通知（`announcement`）から開く。
 * すべてのユーザーに送る内容のため、ログインしていれば、送った後に登録したユーザーも読める
 */
export default async function AnnouncementPage({
  params,
}: AnnouncementPageProps) {
  const { announcementId } = await params;
  await requireUser();
  const announcement = await findAnnouncement(announcementId);
  if (!announcement) {
    notFound();
  }

  return (
    <main className={styles.main}>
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
          <time dateTime={announcement.createdAt.toISOString()}>
            {formatTimestampJst(announcement.createdAt)}
          </time>
        </p>
      </header>

      <Surface>
        <AnnouncementBody body={announcement.body} />
      </Surface>
    </main>
  );
}
