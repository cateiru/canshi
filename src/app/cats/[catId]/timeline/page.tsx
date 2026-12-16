import { notFound } from "next/navigation";
import { Suspense } from "react";
import { TbTimeline } from "react-icons/tb";
import { Breadcrumb } from "@/components/ui";
import { getAccessibleCat } from "@/features/auth/presentation/session";
import {
  formatMemorialDate,
  isMemorialCat,
} from "@/features/cats/domain/memorial";
import { catPageMetadata } from "@/features/cats/presentation/catPageMetadata";
import { MemorialNotice } from "@/features/cats/presentation/MemorialNotice";
import { getNaiveUtcNow, splitDateTimeUtc } from "@/features/shared/datetime";
import { RecordPageHeading } from "@/features/shared/RecordPageHeading";
import { recordIconTransition } from "@/features/shared/recordIconTransition";
import { Surface } from "@/features/shared/Surface";
import { formatYm, parseYm, shiftYm } from "@/features/shared/yearMonth";
import {
  listTimelineForMonth,
  MAX_PAGE,
  normalizePositiveInt,
} from "@/features/timeline/infrastructure/queries";
import { buildTimelineHref } from "@/features/timeline/presentation/href";
import { TimelineCalendar } from "@/features/timeline/presentation/TimelineCalendar";
import { TimelineEntryList } from "@/features/timeline/presentation/TimelineEntryList";
import { TimelineEntryListSkeleton } from "@/features/timeline/presentation/TimelineEntryListSkeleton";
import styles from "./page.module.css";

export const dynamic = "force-dynamic";

export const generateMetadata = catPageMetadata(
  (catName) => `${catName}のタイムライン`,
);

const PAGE_SIZE = 20;
const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

// listTimelineForMonth 内部でも同じ上限でクランプされるが、極端な値
// （Infinity・巨大な数値など）を問い合わせに渡さないよう、あらかじめ丸めておく。
// ページ送りのリンクは、総ページ数で丸めた後の page（戻り値）から作る
function parsePage(value: string | undefined): number {
  const parsed = Number.parseInt(value ?? "", 10);
  return normalizePositiveInt(parsed, MAX_PAGE);
}

// date は「表示中の月（ym）に属する日付」のときだけ有効にする。書式違反や
// 月をまたいだ古い date パラメータ（例えば前月選択中に月送りリンクを踏んだ場合）は
// 無視し、月全体の表示にフォールバックする
function parseSelectedDate(
  value: string | undefined,
  ym: string,
): string | null {
  if (value == null || !DATE_PATTERN.test(value)) {
    return null;
  }
  return value.slice(0, 7) === ym ? value : null;
}

type TimelinePageProps = {
  params: Promise<{ catId: string }>;
  searchParams: Promise<{
    page?: string;
    ym?: string;
    date?: string;
  }>;
};

export default async function TimelinePage({
  params,
  searchParams,
}: TimelinePageProps) {
  const { catId } = await params;
  const { page: pageParam, ym: ymParam, date: dateParam } = await searchParams;
  const cat = await getAccessibleCat(catId);

  if (!cat) {
    notFound();
  }

  const requestedPage = parsePage(pageParam);

  // サーバーの実UTC時刻ではなく、記録の保存値と同じ「naive UTC」の現在時刻を
  // 基準にする（datetime.ts の getNaiveUtcNow を参照）。実UTCのまま使うと
  // JST 0時〜9時台にカレンダーの既定表示月・今日のハイライトが1日ずれる
  const nowDateKey = splitDateTimeUtc(getNaiveUtcNow()).date;
  // メモリーへ移した猫は、メモリーへ移した日より後を表示しないため、初期表示をその日にする
  const memorial = isMemorialCat(cat);
  const initialDateKey = cat.memorialDate ?? nowDateKey;
  const currentMonth = {
    year: Number.parseInt(initialDateKey.slice(0, 4), 10),
    month: Number.parseInt(initialDateKey.slice(5, 7), 10),
  };
  const { year, month } = parseYm(ymParam, currentMonth);
  const ym = formatYm({ year, month });
  // ym・date のどちらのクエリも付いていない、リンクを一切経由しない素の初期表示
  // （メニューからの遷移・ブックマーク等）でだけ、今日をクリックした状態にする。
  // カレンダー内のリンクは月送り・日付選択のどちらも必ず ym を付与するため、
  // これらを踏んだ結果 date が外れたケース（同じ日を再クリックして絞り込みを
  // 解除した場合など）とは ymParam の有無で区別できる
  const selectedDate =
    ymParam == null && dateParam == null
      ? initialDateKey
      : parseSelectedDate(dateParam, ym);

  // 記録の読み込みには時間がかかるため、ここでは待たずに読み込みを始めるだけにする。
  // ページの枠（パンくず・見出し・カレンダーの月の枠）を先に返して遷移をすぐに終え、
  // 記録の一覧は Suspense の中で、カレンダーのアイコンは解決したときに表示する
  const timeline = listTimelineForMonth(catId, year, month, {
    page: requestedPage,
    pageSize: PAGE_SIZE,
    date: selectedDate ?? undefined,
    // カレンダーをスワイプしているあいだに、前後の月の記録のアイコンも見せる
    includeAdjacentMonths: true,
  });
  const datesByDay = timeline.then((result) => result.datesByDay);

  const prevMonth = shiftYm({ year, month }, -1);
  const nextMonth = shiftYm({ year, month }, 1);
  // 月を移動すると選択中の日付は別の月に属することになるため、date は
  // 引き継がず月全体の表示に戻す。ページも 1 に戻す
  const prevMonthHref = buildTimelineHref(catId, {
    page: 1,
    ym: formatYm(prevMonth),
  });
  const nextMonthHref = buildTimelineHref(catId, {
    page: 1,
    ym: formatYm(nextMonth),
  });

  const emptyMessage = selectedDate
    ? `${selectedDate.slice(0, 4)}年${Number.parseInt(selectedDate.slice(5, 7), 10)}月${Number.parseInt(selectedDate.slice(8, 10), 10)}日の記録がありません。`
    : `${year}年${month}月の記録がありません。`;

  return (
    <main className={styles.main}>
      <Breadcrumb
        items={[
          { label: "トップ", href: "/home" },
          { label: "ねこ一覧", href: "/cats" },
          { label: cat.name, href: `/cats/${catId}` },
          { label: "タイムライン" },
        ]}
      />

      <RecordPageHeading
        icon={TbTimeline}
        iconTransition={recordIconTransition("timeline")}
      >
        {cat.name}のタイムライン
      </RecordPageHeading>

      {cat.memorialDate ? (
        <MemorialNotice>
          <p>
            {formatMemorialDate(cat.memorialDate)}
            にメモリーに移しました。この日までの思い出を表示しています。
          </p>
        </MemorialNotice>
      ) : null}

      <Surface title="カレンダー">
        <TimelineCalendar
          catId={catId}
          year={year}
          month={month}
          ym={ym}
          datesByDay={datesByDay}
          todayKey={nowDateKey}
          selectedDate={selectedDate}
          prevHref={prevMonthHref}
          nextHref={nextMonthHref}
          showMemorialLegend={memorial}
        />
      </Surface>

      {selectedDate ? (
        <p className={styles.dateFilterLabel}>
          {selectedDate.slice(0, 4)}年
          {Number.parseInt(selectedDate.slice(5, 7), 10)}月
          {Number.parseInt(selectedDate.slice(8, 10), 10)}日の記録
        </p>
      ) : null}

      <Suspense
        // 月・日付・ページを切り替えるたびに別の Suspense にする。同じ Suspense のままだと、
        // 遷移のあいだは表示済みの一覧を残して読み込みを待つため、スケルトンが出ず遷移も遅れる
        key={`${ym}:${selectedDate ?? ""}:${requestedPage}`}
        fallback={<TimelineEntryListSkeleton />}
      >
        <TimelineEntryList
          catId={catId}
          ym={ym}
          selectedDate={selectedDate}
          emptyMessage={emptyMessage}
          timeline={timeline}
          readOnly={memorial}
        />
      </Suspense>
    </main>
  );
}
