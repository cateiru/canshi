import {
  diffDays,
  getNaiveLocalDateParts,
  type LocalDate,
} from "@/domain/notifications/rules/localDate";
import {
  isInPeriod,
  isSameMonth,
  markDays,
  recentMonths,
  recentPeriod,
} from "../../calculations";
import { defineHighlightSet, type HighlightCard } from "../../definition";
import { formatCount } from "../../labels";
import { type MonthlyCount, monthlyCountChart } from "../../monthlyCounts";
import { HIGHLIGHT_MONTHS, type HighlightBrushingRecord } from "../../sources";
import {
  averageAmount,
  DAYS_PER_WEEK,
  weeklyTrendChart,
} from "../../weeklyAmounts";

/** 続けてできていると伝えるのに要る週の数 */
const MIN_STREAK_WEEKS = 3;
/** 縦棒に並べる週の数 */
const CHARTED_WEEKS = 5;

/** 抜け毛の多い月を伝えるのに要る、抜け毛の量を入力した月の数 */
const MIN_SHED_MONTHS = 6;
/** 同じく、いちばん多い月の「多い」の回数。1〜2 回の差で決めない */
const MIN_HEAVY_COUNT = 3;
/** 「多め」と並べる月の数の上限。季節のように、かたまって多いときだけ伝える */
const MAX_HEAVY_MONTHS = 3;

/** かかった時間を見る日数。きょうを含む */
const DURATION_DAYS = 90;
/** 平均を伝えるのに要る、時間のある記録の数 */
const MIN_DURATION_RECORDS = 3;
/** 平均して、縦棒に並べる記録の数 */
const CHARTED_DURATIONS = 6;

type HabitInput = {
  /** この 1 年の記録。古い順で、1 つ以上ある */
  records: readonly HighlightBrushingRecord[];
  performedAts: readonly Date[];
  latestAt: Date;
};

/** この 7 日の回数 */
const weekCount: HighlightCard<HabitInput> = {
  kind: "brushingWeekCount",
  group: "habit",
  recordTypes: ["brushing"],
  evaluate({ performedAts, latestAt }, { today }) {
    // 毎日することではないため、途中のきょうを入れても、少なくは見えない
    const week = recentPeriod(today, DAYS_PER_WEEK);
    const ats = performedAts.filter((at) => isInPeriod(at, week));
    return ats.length === 0
      ? null
      : {
          recordedAt: latestAt,
          text: `この${formatCount(DAYS_PER_WEEK, "日")}で${formatCount(ats.length, "回")}ブラッシングしました。`,
          chart: { type: "weekday", days: markDays(week, ats), mark: "check" },
        };
  },
};

/** 週に 1 回以上を、続けてできている */
const weeklyStreak: HighlightCard<HabitInput> = {
  kind: "brushingWeeklyStreak",
  group: "habit",
  recordTypes: ["brushing"],
  evaluate({ performedAts, latestAt }, { today }) {
    const counts = countByWeek(performedAts, today);
    const missedWeek = counts.indexOf(0);
    const streak = missedWeek === -1 ? counts.length : missedWeek;
    if (streak < MIN_STREAK_WEEKS) {
      return null;
    }
    // 読んだ記録のはじめまで続いていれば、それより前から続いているかもしれない
    const weeks = `${formatCount(streak, "週")}${missedWeek === -1 ? "以上" : ""}`;
    return {
      recordedAt: latestAt,
      text: `${weeks}続けて、週に1回以上できています。`,
      chart: weeklyTrendChart(
        counts.slice(0, Math.min(streak, CHARTED_WEEKS)),
        (count) => formatCount(count, "回"),
      ),
    };
  },
};

/** 抜け毛の「多い」が多かった月 */
const heavyMonths: HighlightCard<HabitInput> = {
  kind: "brushingHeavyMonths",
  group: "habit",
  recordTypes: ["brushing"],
  evaluate({ records }, { today }) {
    // 抜け毛の量は、入力しないこともある。入力した記録のない月は、少なかったのかがわからない
    const entered = records.filter(({ shedAmount }) => shedAmount !== null);
    const months = countHeavyByMonth(entered, today);
    const recordedCount = months.filter(({ isRecorded }) => isRecorded).length;
    const topCount = Math.max(...months.map(({ count }) => count));
    // 同じ回数の月が隣り合うと、値の文字が重なる。色と値を付けるのは、新しいほうの 1 本だけにする
    const top = months.findLast(({ count }) => count === topCount);
    if (recordedCount < MIN_SHED_MONTHS || topCount < MIN_HEAVY_COUNT) {
      return null;
    }
    // いちばん多い月の 3 分の 2 以上あった月を、「多め」とみなす
    const heavy = months.filter(({ count }) => count * 3 >= topCount * 2);
    // どの月も同じくらいなら、「多め」とは言えない
    if (heavy.length > MAX_HEAVY_MONTHS || heavy.length * 2 >= recordedCount) {
      return null;
    }
    return {
      recordedAt: entered[entered.length - 1].performedAt,
      text: `抜け毛は、${heavy.map(({ month }) => `${month.month}月`).join("と")}に多めです。`,
      chart: monthlyCountChart(months, (month) => month === top),
    };
  },
};

/** 1 回にかけている時間 */
const averageDuration: HighlightCard<HabitInput> = {
  kind: "brushingAverageDuration",
  group: "habit",
  recordTypes: ["brushing"],
  evaluate({ records }, { today }) {
    const period = recentPeriod(today, DURATION_DAYS);
    const timed = records
      .flatMap(({ performedAt, durationMinutes }) =>
        durationMinutes !== null && isInPeriod(performedAt, period)
          ? [{ performedAt, durationMinutes }]
          : [],
      )
      .slice(-CHARTED_DURATIONS);
    if (timed.length < MIN_DURATION_RECORDS) {
      return null;
    }
    const latest = timed[timed.length - 1];
    const average = averageAmount(
      timed.map(({ durationMinutes }) => durationMinutes),
    );
    return {
      recordedAt: latest.performedAt,
      text: `1回の長さは、平均${formatCount(average, "分")}です。`,
      chart: {
        type: "column",
        columns: timed.map((record) => {
          const { month, day } = getNaiveLocalDateParts(record.performedAt);
          return {
            // 6 本並べるため、「12月3日」より短く書く
            label: `${month}/${day}`,
            value: record.durationMinutes,
            valueText: formatCount(record.durationMinutes, "分"),
            isEmphasized: record === latest,
          };
        }),
        average: null,
        note: null,
      },
    };
  },
};

/** ブラッシングのハイライトのうち、習慣と、月ごとの傾向を伝えるもの */
export const BRUSHING_HABIT_HIGHLIGHTS = defineHighlightSet<HabitInput>(
  ({ brushingRecords }) => {
    const performedAts = brushingRecords.map(({ performedAt }) => performedAt);
    const latestAt = performedAts.at(-1);
    return latestAt
      ? { records: brushingRecords, performedAts, latestAt }
      : null;
  },
  [weekCount, weeklyStreak, heavyMonths, averageDuration],
);

/** 週ごとの回数。きょうまでの 7 日から順にさかのぼって並べる。読んだ期間に、7 日とも入る週だけを数える */
function countByWeek(ats: readonly Date[], today: LocalDate): number[] {
  const [firstDay] = recentMonths(today, HIGHLIGHT_MONTHS);
  const weekCount = Math.floor((diffDays(today, firstDay) + 1) / DAYS_PER_WEEK);
  const atsByWeeksAgo = Map.groupBy(ats, (at) =>
    Math.floor(diffDays(today, getNaiveLocalDateParts(at)) / DAYS_PER_WEEK),
  );
  return Array.from(
    { length: weekCount },
    (_, weeksAgo) => atsByWeeksAgo.get(weeksAgo)?.length ?? 0,
  );
}

/** きょうの月までの 1 年の、月ごとの「多い」の回数。`entered` は、抜け毛の量を入力した記録 */
function countHeavyByMonth(
  entered: readonly HighlightBrushingRecord[],
  today: LocalDate,
): MonthlyCount[] {
  return recentMonths(today, HIGHLIGHT_MONTHS).map((month) => {
    const records = entered.filter(({ performedAt }) =>
      isSameMonth(getNaiveLocalDateParts(performedAt), month),
    );
    return {
      month,
      count: records.filter(({ shedAmount }) => shedAmount === "more").length,
      isRecorded: records.length > 0,
    };
  });
}
