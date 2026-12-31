import {
  addDays,
  diffDays,
  type LocalDate,
  localDateKey,
  localDateToUtcMidnight,
} from "@/domain/notifications/rules/localDate";
import { daysInPeriod, type Period } from "../calculations";
import { defineHighlightSet, type HighlightCard } from "../definition";
import { formatCount, formatMonthDay } from "../labels";
import {
  type HighlightSources,
  RECORD_COUNT_MILESTONES,
  RECORD_MILESTONE_SHOWN_DAYS,
  RECORD_STREAK_MILESTONES,
} from "../sources";

type RecordInput = Pick<HighlightSources, "recordCounts"> & {
  /** 毎日記録が続いている期間。続いていなければ null */
  streak: Period | null;
};

/** 記録の数が、区切りに達した */
const recordCount: HighlightCard<RecordInput> = {
  kind: "recordCount",
  group: "milestone",
  recordTypes: ["recordCount"],
  evaluate({ recordCounts: { total, previous } }, { cat, today }) {
    const milestone = RECORD_COUNT_MILESTONES.find(
      (count) => previous < count && count <= total,
    );
    return milestone === undefined
      ? null
      : {
          // どの記録で達したかは読んでいないため、日付だけで決まるカードと同じにする
          recordedAt: localDateToUtcMidnight(today),
          text: `${cat.name}の記録が、${formatCount(milestone, "件")}になりました。`,
          chart: null,
        };
  },
};

/** 毎日の記録が、区切りの日数まで続いた */
const recordStreak: HighlightCard<RecordInput> = {
  kind: "recordStreak",
  group: "milestone",
  recordTypes: ["recordStreak"],
  evaluate({ streak }, { today }) {
    if (!streak) {
      return null;
    }
    const days = daysInPeriod(streak);
    // きょうの記録がまだなくても、区切りに達した日から数えて、伝える日数を過ぎたら出さない
    const daysUntilToday = diffDays(today, streak.from) + 1;
    const isReached = RECORD_STREAK_MILESTONES.some(
      (milestone) =>
        milestone <= days.length &&
        daysUntilToday < milestone + RECORD_MILESTONE_SHOWN_DAYS,
    );
    if (!isReached) {
      return null;
    }
    return {
      recordedAt: localDateToUtcMidnight(streak.to),
      text: `${formatCount(days.length, "日")}続けて、記録しています。`,
      chart: {
        type: "day",
        days: days.map((day) => ({ date: localDateKey(day), isMarked: true })),
        startLabel: formatMonthDay(streak.from),
        endLabel: diffDays(today, streak.to) === 0 ? "きょう" : "きのう",
        markedLabel: null,
      },
    };
  },
};

/** 種類を問わず、記録を付けていることからわかるハイライト */
export const RECORD_HIGHLIGHTS = defineHighlightSet<RecordInput>(
  ({ recordCounts, recordedDates }, { today }) => ({
    recordCounts,
    streak: findStreak(new Set(recordedDates), today),
  }),
  [recordCount, recordStreak],
);

/** 毎日記録が続いている期間。きょうの記録がまだなければ、きのうまでの続きにする */
function findStreak(
  recordedDates: ReadonlySet<string>,
  today: LocalDate,
): Period | null {
  const isRecorded = (day: LocalDate) => recordedDates.has(localDateKey(day));
  const to = isRecorded(today) ? today : addDays(today, -1);
  if (!isRecorded(to)) {
    return null;
  }
  let from = to;
  for (
    let previous = addDays(from, -1);
    isRecorded(previous);
    previous = addDays(previous, -1)
  ) {
    from = previous;
  }
  return { from, to };
}
