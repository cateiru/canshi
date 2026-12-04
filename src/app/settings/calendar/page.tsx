import { CalendarFeedIcon } from "@canshi/shared/ui/RecordIcons";
import type { Metadata } from "next";
import Link from "next/link";
import { Breadcrumb, Heading } from "@/components/ui";
import { requireUser } from "@/features/auth/presentation/session";
import { getCalendarFeedForUser } from "@/features/calendar-feeds/infrastructure/queries";
import { CalendarFeedActions } from "@/features/calendar-feeds/presentation/CalendarFeedActions";
import { helpHref } from "@/features/help/topics";
import { formatDateTimeUtc, getNaiveUtcNow } from "@/features/shared/datetime";
import { RecordPageHeading } from "@/features/shared/RecordPageHeading";
import { Surface } from "@/features/shared/Surface";
import styles from "./page.module.css";

export const metadata: Metadata = {
  title: "カレンダー連携",
};

export const dynamic = "force-dynamic";

/** カレンダーアプリに表示する予定の種類と、載る条件 */
const FEED_CONTENTS = [
  {
    title: "掃除",
    description:
      "次回の予定日。一度も記録していない掃除や、無効にした掃除は載りません。",
  },
  {
    title: "通院",
    description: "通院記録に入れた、今日以降の次回の受診予定。",
  },
  {
    title: "服薬",
    description: "服用中の薬の、開始日から終了予定日まで。",
  },
  {
    title: "誕生日",
    description: "生年月日を日まで登録したねこの誕生日（毎年）。",
  },
];

/**
 * カレンダー連携の設定。Google カレンダーなどのカレンダーアプリが購読する URL の発行・作り直し・停止ができる。
 * URL（トークン）は保存していないため、発行したとき以外は表示しない
 */
export default async function CalendarFeedSettingsPage() {
  const user = await requireUser();
  const feed = await getCalendarFeedForUser(user.id);

  return (
    <main className={styles.main}>
      <Breadcrumb
        items={[
          { label: "トップ", href: "/home" },
          { label: "設定", href: "/settings" },
          { label: "外部接続", href: "/settings/external-connections" },
          { label: "カレンダー連携" },
        ]}
      />

      <header className={styles.header}>
        <RecordPageHeading icon={CalendarFeedIcon}>
          カレンダー連携
        </RecordPageHeading>
        <p className={styles.description}>
          Google カレンダーや iPhone
          のカレンダーなどに、ねこの掃除・通院・服薬の予定と誕生日を表示します。発行した
          URL をカレンダーアプリに登録してください。登録のしかたは、
          <Link href={helpHref("calendar")} className={styles.link}>
            ヘルプの「カレンダーと連携する方法」
          </Link>
          を見てください。
        </p>
      </header>

      <section className={styles.section} aria-labelledby="calendar-feed-url">
        <Heading level={2} size="lg" id="calendar-feed-url">
          カレンダーの URL
        </Heading>
        <Surface className={styles.feed}>
          {feed ? (
            <dl className={styles.details}>
              <div>
                <dt>発行日時</dt>
                <dd>{formatDateTimeUtc(getNaiveUtcNow(feed.updatedAt))}</dd>
              </div>
              <div>
                <dt>カレンダーアプリが最後に読んだ日時</dt>
                <dd>
                  {feed.lastAccessedAt
                    ? formatDateTimeUtc(getNaiveUtcNow(feed.lastAccessedAt))
                    : "まだ読まれていません"}
                </dd>
              </div>
            </dl>
          ) : (
            <p className={styles.description}>URL はまだ発行していません。</p>
          )}
          <p className={styles.description}>
            {feed
              ? "URL は発行したときだけ表示します。わからなくなったときや、漏れたおそれのあるときは、作り直してください。"
              : "URL は発行したときだけ表示します。URL を知っている人はねこの予定を見られるため、ほかの人に見せないでください。"}
          </p>
          <CalendarFeedActions issued={feed != null} />
        </Surface>
      </section>

      <section
        className={styles.section}
        aria-labelledby="calendar-feed-contents"
      >
        <Heading level={2} size="lg" id="calendar-feed-contents">
          カレンダーに表示する予定
        </Heading>
        <p className={styles.description}>
          あなたが所属しているすべての家のねこの予定を表示します（メモリーに移したねこは表示しません）。あとから参加した家のねこも表示します。
        </p>
        <dl className={styles.contents}>
          {FEED_CONTENTS.map(({ title, description }) => (
            <div key={title}>
              <dt>{title}</dt>
              <dd>{description}</dd>
            </div>
          ))}
        </dl>
        <p className={styles.description}>
          記録を変えてから予定に反映されるまでの時間は、カレンダーアプリが読み直す間隔によります（数時間かかることもあります）。
        </p>
      </section>
    </main>
  );
}
