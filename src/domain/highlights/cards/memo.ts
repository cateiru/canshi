import { isMemorialCat } from "@/domain/cats/memorial";
import {
  compareLocalDate,
  diffDays,
  getNaiveLocalDateParts,
  type LocalDate,
} from "@/domain/notifications/rules/localDate";
import {
  addYears,
  aroundYearsAgo,
  isInPeriod,
  recentPeriod,
} from "../calculations";
import type { HighlightMemoChart } from "../charts";
import { defineHighlightSet, type HighlightCard } from "../definition";
import { formatCount, formatYearMonthDay, truncateText } from "../labels";
import { recordedDaysChart } from "../recordedDays";
import {
  type HighlightMemo,
  type HighlightSources,
  MEMO_RECENT_DAYS,
  MEMO_YEARS_AGO,
} from "../sources";

/** 伝える、ラベルの付いたメモの数の区切り。大きい順 */
const LABEL_MILESTONES = [100, 50, 10];
/** 順位に並べるラベルの数 */
const RANKED_LABEL_COUNT = 3;

/** 最近のメモの数を伝えるのに要る件数 */
const MIN_RECENT_MEMOS = 3;

/** はじめてのメモから、ちょうど何年かがたったことを伝える日数 */
const ANNIVERSARY_SHOWN_DAYS = 7;

/** 引用する本文の長さ。画面では、はじめの 3 行だけを出す */
const QUOTED_LENGTH = 100;

type MemoInput = Pick<HighlightSources, "memos" | "memoLabels"> & {
  /** はじめてのメモから、ちょうど何年かがたったとき。伝えないときは null */
  anniversary: { memo: HighlightMemo; years: number } | null;
};

/** 同じラベルの付いたメモが、区切りの数になった */
const labelCount: HighlightCard<MemoInput> = {
  kind: "memoLabelCount",
  group: "habit",
  recordTypes: ["memo"],
  evaluate({ memoLabels }) {
    const ranking = memoLabels.toSorted((a, b) => b.count - a.count);
    const [reached] = ranking
      .flatMap((label) => {
        const milestone = LABEL_MILESTONES.find(
          (value) => label.previousCount < value && value <= label.count,
        );
        return milestone === undefined ? [] : { label, milestone };
      })
      .toSorted((a, b) => b.milestone - a.milestone);
    if (!reached) {
      return null;
    }
    const { label } = reached;
    // 区切りになったラベルが上から 3 つに入らないときは、3 つ目の代わりに並べる
    const others = ranking
      .filter((item) => item !== label)
      .slice(0, RANKED_LABEL_COUNT - 1);
    return {
      recordedAt: label.latestAt,
      text: `「${label.name}」のメモが、${formatCount(label.count, "件")}になりました。`,
      chart:
        others.length === 0
          ? null
          : {
              type: "ranking",
              items: ranking
                .filter((item) => item === label || others.includes(item))
                .map((item) => ({
                  label: item.name,
                  value: item.count,
                  valueText: formatCount(item.count, "件"),
                  isEmphasized: item === label,
                })),
            },
    };
  },
};

/** 最近残したメモの数 */
const recentCount: HighlightCard<MemoInput> = {
  kind: "memoRecentCount",
  group: "habit",
  recordTypes: ["memo"],
  evaluate({ memos }, { today }) {
    const period = recentPeriod(today, MEMO_RECENT_DAYS);
    const recent = memos
      .map(({ at }) => at)
      .filter((at) => isInPeriod(at, period));
    if (recent.length < MIN_RECENT_MEMOS) {
      return null;
    }
    return {
      recordedAt: recent[recent.length - 1],
      text: `この${formatCount(MEMO_RECENT_DAYS, "日")}で、${formatCount(recent.length, "件")}のメモを残しました。`,
      chart: recordedDaysChart(period, recent),
    };
  },
};

/** 1 年前・2 年前のきょうのメモ */
const yearsAgo: HighlightCard<MemoInput> = {
  kind: "memoYearsAgo",
  group: "milestone",
  recordTypes: ["memo"],
  isShownForMemorial: true,
  evaluate({ memos, anniversary }, { today }) {
    // 同じメモを 2 枚で引用しないよう、はじめてのメモのカードに出すものは除く
    const quotable = memos.filter(
      (memo) => memo.hasDate && memo !== anniversary?.memo,
    );
    // 前後 1 日のメモより、ちょうど同じ日のメモを優先する
    for (const isSameDay of [true, false]) {
      for (const years of MEMO_YEARS_AGO) {
        const day = addYears(today, -years);
        const period = isSameDay
          ? { from: day, to: day }
          : aroundYearsAgo(today, years);
        const memo = quotable.findLast(({ at }) => isInPeriod(at, period));
        if (memo) {
          return {
            recordedAt: memo.at,
            text: `${years}年前の${isSameDay ? "きょう" : "いまごろ"}のメモがあります。`,
            chart: memoChart(memo),
          };
        }
      }
    }
    return null;
  },
};

/** はじめてのメモから、ちょうど何年かがたった */
const firstAnniversary: HighlightCard<MemoInput> = {
  kind: "memoFirstAnniversary",
  group: "milestone",
  recordTypes: ["memo"],
  evaluate({ anniversary }) {
    return (
      anniversary && {
        recordedAt: anniversary.memo.at,
        text: `はじめてのメモから、${anniversary.years}年がたちました。`,
        chart: memoChart(anniversary.memo),
      }
    );
  },
};

/** メモのハイライト */
export const MEMO_HIGHLIGHTS = defineHighlightSet<MemoInput>(
  ({ memos, memoLabels }, { cat, today }) =>
    memos.length === 0
      ? null
      : {
          memos,
          memoLabels,
          // メモリーへ移した猫には出さないため、「1 年前のきょう」からも除かない
          anniversary: isMemorialCat(cat)
            ? null
            : findAnniversary(memos[0], today),
        },
  [labelCount, recentCount, yearsAgo, firstAnniversary],
);

/** ちょうど何年かがたった日から、`ANNIVERSARY_SHOWN_DAYS` 日間だけ返す */
function findAnniversary(
  memo: HighlightMemo,
  today: LocalDate,
): MemoInput["anniversary"] {
  const day = getNaiveLocalDateParts(memo.at);
  const yearsOfToday = today.year - day.year;
  // ことしの記念日がまだなら、去年の記念日から数える（年末の記念日を、年が明けてからも伝えるため）
  const years =
    compareLocalDate(addYears(day, yearsOfToday), today) > 0
      ? yearsOfToday - 1
      : yearsOfToday;
  return years >= 1 &&
    diffDays(today, addYears(day, years)) < ANNIVERSARY_SHOWN_DAYS
    ? { memo, years }
    : null;
}

function memoChart({
  at,
  hasDate,
  content,
  labelNames,
}: HighlightMemo): HighlightMemoChart {
  const date = formatYearMonthDay(getNaiveLocalDateParts(at));
  return {
    type: "memo",
    body: truncateText(content, QUOTED_LENGTH),
    // 日付を残さないメモは、一覧に日付が出ないため、作成した日だとわかるようにする
    caption: [hasDate ? date : `${date}に作成`, ...labelNames].join("・"),
  };
}
