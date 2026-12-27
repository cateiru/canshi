"use client";

import { TbTimeline } from "react-icons/tb";
import { Breadcrumb } from "@/components/ui";
import { formatMemorialDate } from "@/features/cats/domain/memorial";
import { CatPageScopeDocument } from "@/features/cats/presentation/cats.generated";
import { MemorialNotice } from "@/features/cats/presentation/MemorialNotice";
import type { CursorPage } from "@/features/graphql/presentation/client/cursorPage";
import { GraphqlPagination } from "@/features/graphql/presentation/client/GraphqlPagination";
import { GraphqlQueryFallback } from "@/features/graphql/presentation/client/GraphqlQueryFallback";
import {
  type GraphqlQueryResult,
  useGraphqlQuery,
} from "@/features/graphql/presentation/client/useGraphqlQuery";
import { fromGraphqlNameEnum } from "@/features/graphql/presentation/enumValues";
import { getNaiveUtcNow, splitDateTimeUtc } from "@/features/shared/datetime";
import { PageTitle } from "@/features/shared/PageTitle";
import { RecordPageHeading } from "@/features/shared/RecordPageHeading";
import { Surface } from "@/features/shared/Surface";
import {
  formatYm,
  shiftYm,
  toMonthDateRange,
} from "@/features/shared/yearMonth";
import { buildTimelineHref } from "./href";
import { TimelineCalendar } from "./TimelineCalendar";
import { TimelineEntryCard } from "./TimelineEntryCard";
import styles from "./TimelinePage.module.css";
import {
  TimelineCalendarDocument,
  TimelineEntriesDocument,
  type TimelineEntriesQuery,
  type TimelineEntriesQueryVariables,
} from "./timeline.generated";
import { resolveTimelineView } from "./timelineView";

const PAGE_SIZE = 20;

type SearchParam = string | string[] | undefined;

type TimelinePageProps = {
  catId: string;
  /** URL で指定した年月（`YYYY-MM`）と日付（`YYYY-MM-DD`） */
  ym: SearchParam;
  date: SearchParam;
  /** URL で指定した位置 */
  page: CursorPage;
};

/** タイムライン。月のカレンダーと、月（または選んだ日）の記録・記念日の一覧 */
export function TimelinePage({ catId, ...location }: TimelinePageProps) {
  // 記録の日時と同じ、時計の数字をそのまま UTC とした今日の日付。開いたまま日付をまたいだら変わるよう、覚えておかない
  const today = splitDateTimeUtc(getNaiveUtcNow()).date;
  const query = useGraphqlQuery(CatPageScopeDocument, { id: catId });

  if (query.status === "error") {
    return (
      <main className={styles.main}>
        <GraphqlQueryFallback query={query} />
      </main>
    );
  }
  const cat = query.status === "success" ? query.data.cat : null;
  // メモリーへ移した猫は、メモリーへ移した日より後を表示しないため、初めにその日を出す
  const initialDate = cat?.memorialDate ?? today;
  return (
    <TimelineContent
      // 猫を読み終わる前から、今日の記録を読み始める。メモリーへ移した猫だとわかったら、作り直して読み直す
      key={initialDate}
      {...location}
      catId={catId}
      cat={cat}
      today={today}
      initialDate={initialDate}
    />
  );
}

type TimelineContentProps = TimelinePageProps & {
  /** 読んでいるあいだは null */
  cat: { name: string; memorialDate: string | null } | null;
  today: string;
  initialDate: string;
};

function TimelineContent({
  catId,
  cat,
  today,
  initialDate,
  page,
  ...location
}: TimelineContentProps) {
  const { month, selectedDate } = resolveTimelineView(location, initialDate);
  const ym = formatYm(month);
  const prevMonth = shiftYm(month, -1);
  const nextMonth = shiftYm(month, 1);
  const calendarQuery = useGraphqlQuery(TimelineCalendarDocument, {
    catId,
    // カレンダーをスワイプしているあいだに、前後の月の記録のアイコンも見せる
    ...toMonthDateRange(prevMonth, nextMonth),
  });
  const query = useGraphqlQuery(TimelineEntriesDocument, {
    catId,
    ...(selectedDate
      ? { from: selectedDate, to: selectedDate }
      : toMonthDateRange(month)),
    ...page,
    ...(page.before ? { last: PAGE_SIZE } : { first: PAGE_SIZE }),
  });

  if (!cat) {
    return (
      <main className={styles.main}>
        <GraphqlQueryFallback
          query={{ status: "loading", reload: query.reload }}
        />
      </main>
    );
  }
  const { memorialDate } = cat;
  const isCalendarRead = calendarQuery.status === "success";
  const datesByDay = new Map(
    (isCalendarRead
      ? (calendarQuery.data.cat?.timelineCalendar ?? [])
      : []
    ).map(({ date, types }) => [date, types.map(fromGraphqlNameEnum)]),
  );

  return (
    <main
      className={styles.main}
      aria-busy={(query.status === "success" && query.isPrevious) || undefined}
    >
      <PageTitle>{`${cat.name}のタイムライン`}</PageTitle>
      <Breadcrumb
        items={[
          { label: "ねこ一覧", href: "/cats" },
          { label: cat.name, href: `/cats/${catId}` },
          { label: "タイムライン" },
        ]}
      />

      <RecordPageHeading icon={TbTimeline}>
        {cat.name}のタイムライン
      </RecordPageHeading>

      {memorialDate ? (
        <MemorialNotice>
          <p>
            {formatMemorialDate(memorialDate)}
            にメモリーに移しました。この日までの思い出を表示しています。
          </p>
        </MemorialNotice>
      ) : null}

      <Surface title="カレンダー">
        <TimelineCalendar
          catId={catId}
          year={month.year}
          month={month.month}
          ym={ym}
          datesByDay={datesByDay}
          busy={
            calendarQuery.status === "loading" ||
            (isCalendarRead && calendarQuery.isPrevious)
          }
          todayKey={today}
          selectedDate={selectedDate}
          // 月を移ると、選んでいた日は別の月の日になるため、月全体の表示に戻す
          prevHref={buildTimelineHref(catId, { ym: formatYm(prevMonth) })}
          nextHref={buildTimelineHref(catId, { ym: formatYm(nextMonth) })}
          showMemorialLegend={memorialDate !== null}
        />
        {calendarQuery.status === "error" ? (
          <GraphqlQueryFallback query={calendarQuery} />
        ) : null}
      </Surface>

      {query.status === "success" ? (
        <TimelineEntries
          catId={catId}
          page={page}
          query={query}
          readOnly={memorialDate !== null}
        />
      ) : (
        <GraphqlQueryFallback query={query} />
      )}
    </main>
  );
}

type TimelineEntriesProps = {
  catId: string;
  page: CursorPage;
  query: Extract<
    GraphqlQueryResult<TimelineEntriesQuery, TimelineEntriesQueryVariables>,
    { status: "success" }
  >;
  /** true なら記録の編集の導線を出さない（メモリーへ移した猫のタイムライン） */
  readOnly: boolean;
};

/**
 * 記録・記念日の一覧とページ送り。別の月・日を読んでいるあいだは、前に読んだものを、その月・日のものとして出す
 */
function TimelineEntries({
  catId,
  page,
  query,
  readOnly,
}: TimelineEntriesProps) {
  const { from, to, after, before } = query.variables;
  const [year, month, day] = from.split("-").map(Number);
  const isDay = from === to;
  const period = `${year}年${month}月${isDay ? `${day}日` : ""}`;
  const timeline = query.data.cat?.timeline;
  const entries = timeline?.edges.map(({ node }) => node) ?? [];
  // 指定した位置に記録がなくなっていたら、先頭のページへ移る（`GraphqlPagination`）
  const isEmpty = entries.length === 0 && !after && !before;

  return (
    <>
      {isDay ? <p className={styles.dateFilterLabel}>{period}の記録</p> : null}

      {isEmpty ? (
        <Surface>
          <p>{period}の記録がありません。</p>
        </Surface>
      ) : (
        <ul className={styles.list}>
          {entries.map((entry, index) => (
            <li key={`${entry.type}-${entry.id}`}>
              <TimelineEntryCard
                catId={catId}
                entry={entry}
                isFirst={index === 0}
                isLast={index === entries.length - 1}
                readOnly={readOnly}
              />
            </li>
          ))}
        </ul>
      )}

      {timeline ? (
        <GraphqlPagination
          basePath={buildTimelineHref(catId, {
            ym: from.slice(0, 7),
            date: isDay ? from : undefined,
          })}
          page={page}
          count={entries.length}
          pageSize={PAGE_SIZE}
          pageInfo={timeline.pageInfo}
          isPrevious={query.isPrevious}
        />
      ) : null}
    </>
  );
}
