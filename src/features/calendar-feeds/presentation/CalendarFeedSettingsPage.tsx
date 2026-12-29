import { CalendarFeedIcon } from "@canshi/shared/ui/RecordIcons";
import { Breadcrumb, Heading, Table } from "@/components/ui";
import { GraphqlQueryFallback } from "@/features/graphql/presentation/client/GraphqlQueryFallback";
import { useGraphqlQuery } from "@/features/graphql/presentation/client/useGraphqlQuery";
import { helpHref } from "@/features/help/topics";
import { Link } from "@/features/navigation/Link";
import { formatDateTimeUtc, getNaiveUtcNow } from "@/features/shared/datetime";
import { RecordPageHeading } from "@/features/shared/RecordPageHeading";
import { Surface } from "@/features/shared/Surface";
import { CalendarFeedActions } from "./CalendarFeedActions";
import styles from "./CalendarFeedSettingsPage.module.css";
import {
  CalendarFeedSettingsPageDocument,
  type CalendarFeedSettingsPageQuery,
} from "./calendarFeed.generated";

/** カレンダーアプリに表示する予定の種類と、表示する日・条件（`src/domain/calendar-feeds/feedEvents.ts` の組み立てに合わせる） */
const FEED_CONTENTS = [
  {
    title: "掃除",
    date: "次回の予定日",
    condition: "一度でも記録していて、無効にしていない掃除",
  },
  {
    title: "通院",
    date: "次回の受診予定の日時",
    condition: "通院記録に入れた、今日以降の受診予定",
  },
  {
    title: "服薬",
    date: "開始日から終了予定日まで",
    condition: "服用中で、終了予定日を入れた薬",
  },
  {
    title: "誕生日",
    date: "毎年の誕生日",
    condition: "生年月日を日まで登録したねこ",
  },
];

/**
 * カレンダー連携の設定。Google カレンダーなどのカレンダーアプリが購読する URL の発行・作り直し・停止ができる。
 * URL（トークン）は保存していないため、発行したとき以外は表示しない
 */
export function CalendarFeedSettingsPage() {
  const query = useGraphqlQuery(CalendarFeedSettingsPageDocument, {});

  return (
    <main className={styles.main}>
      <Breadcrumb
        items={[
          { label: "トップ", href: "/cats" },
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
        {query.status === "success" ? (
          <Feed feed={query.data.viewer.calendarFeed} reload={query.reload} />
        ) : (
          <GraphqlQueryFallback query={query} />
        )}
      </section>

      <section
        className={styles.section}
        aria-labelledby="calendar-feed-contents"
      >
        <Heading level={2} size="lg" id="calendar-feed-contents">
          カレンダーに表示する予定
        </Heading>
        <Surface className={styles.contents}>
          <p className={styles.description}>
            あなたが所属しているすべての家のねこの予定を表示します（メモリーに移したねこは表示しません）。あとから参加した家のねこも表示します。
          </p>
          <Table aria-labelledby="calendar-feed-contents">
            <thead>
              <tr>
                <th scope="col">予定</th>
                <th scope="col">表示する日</th>
                <th scope="col">表示する条件</th>
              </tr>
            </thead>
            <tbody>
              {FEED_CONTENTS.map(({ title, date, condition }) => (
                <tr key={title}>
                  <th scope="row" className={styles.contentTitle}>
                    {title}
                  </th>
                  <td>{date}</td>
                  <td>{condition}</td>
                </tr>
              ))}
            </tbody>
          </Table>
          <p className={styles.description}>
            記録を変えてから予定に反映されるまでの時間は、カレンダーアプリが読み直す間隔によります（数時間かかることもあります）。
          </p>
        </Surface>
      </section>
    </main>
  );
}

type FeedProps = {
  /** 発行していなければ null */
  feed: CalendarFeedSettingsPageQuery["viewer"]["calendarFeed"];
  reload: () => Promise<void>;
};

function Feed({ feed, reload }: FeedProps) {
  return (
    <Surface className={styles.feed}>
      {feed ? (
        <dl className={styles.details}>
          <div>
            <dt>発行日時</dt>
            <dd>{formatDateTime(feed.issuedAt)}</dd>
          </div>
          <div>
            <dt>カレンダーアプリが最後に読んだ日時</dt>
            <dd>
              {feed.lastAccessedAt
                ? formatDateTime(feed.lastAccessedAt)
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
      <CalendarFeedActions issued={feed != null} reload={reload} />
    </Surface>
  );
}

function formatDateTime(dateTime: string): string {
  return formatDateTimeUtc(getNaiveUtcNow(new Date(dateTime)));
}
