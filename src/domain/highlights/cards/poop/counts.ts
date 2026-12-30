import {
  addDays,
  compareLocalDate,
  getNaiveLocalDateParts,
  localDateKey,
} from "@/domain/notifications/rules/localDate";
import { countBar } from "../../bars";
import {
  daysInPeriod,
  isInPeriod,
  type Period,
  recentPeriod,
} from "../../calculations";
import { defineHighlightSet, type HighlightCard } from "../../definition";
import { formatCount, formatWeekday } from "../../labels";
import type { HighlightPoopRecord } from "../../sources";

const DAYS_PER_WEEK = 7;

/** 先週と違うと伝えるのに要る、回数の差 */
const MIN_WEEK_DIFFERENCE = 3;

/** 数える量。自由に入力するため、入力欄の例と同じ文字のものだけを使う */
const USUAL_AMOUNT = "ふつう";
const UNUSUAL_AMOUNTS = ["少なめ", "多め"];
/** 量の偏りを伝えるのに要る、量のわかる記録の数 */
const MIN_AMOUNT_RECORDS = 7;

type CountInput = {
  /** きのうで終わる 7 日。途中のきょうを入れると、少なく見えるため数えない */
  week: Period;
  /** `week` の記録。古い順で、1 つ以上ある */
  current: readonly HighlightPoopRecord[];
  /** その前の 7 日の回数。記録がないときと、記録を始めた週で比べられないときは null */
  previousCount: number | null;
  /** `week` より前から記録しているか */
  isRecordedAllWeek: boolean;
};

/** 先週と、回数が違う */
const weekCountChanged: HighlightCard<CountInput> = {
  kind: "poopWeekCountChanged",
  group: "difference",
  recordTypes: ["poop"],
  evaluate({ current, previousCount }) {
    const count = current.length;
    if (previousCount === null || !isChanged(count, previousCount)) {
      return null;
    }
    return {
      recordedAt: current[count - 1].occurredAt,
      text: `回数が、先週より${formatCount(Math.abs(count - previousCount), "回")}${count < previousCount ? "少なめ" : "多め"}です。`,
      chart: {
        type: "comparison",
        groups: [
          {
            title: null,
            bars: [
              countBar("この7日", count, true),
              countBar("前の7日", previousCount, false),
            ],
          },
        ],
        note: null,
      },
    };
  },
};

/** 「ふつう」ではない量が多い */
const unusualAmount: HighlightCard<CountInput> = {
  kind: "poopUnusualAmount",
  group: "difference",
  recordTypes: ["poop"],
  evaluate({ current }) {
    const countOf = (label: string) =>
      current.filter(({ amount }) => amount?.trim() === label).length;
    const usualCount = countOf(USUAL_AMOUNT);
    const unusual = UNUSUAL_AMOUNTS.map((label) => ({
      label,
      count: countOf(label),
    })).filter(({ count }) => count > 0);
    const unusualCount = unusual.reduce((sum, { count }) => sum + count, 0);
    const latest = current.findLast(({ amount }) =>
      UNUSUAL_AMOUNTS.includes(amount?.trim() ?? ""),
    );
    if (
      !latest ||
      unusualCount + usualCount < MIN_AMOUNT_RECORDS ||
      unusualCount < usualCount
    ) {
      return null;
    }
    return {
      recordedAt: latest.occurredAt,
      text: `${unusual.map(({ label }) => `「${label}」`).join("")}のうんちが、この7日で${formatCount(unusualCount, "回")}ありました。`,
      chart: {
        type: "share",
        segments: [
          ...unusual.map(({ label, count }) => countBar(label, count, true)),
          ...(usualCount > 0
            ? [countBar(USUAL_AMOUNT, usualCount, false)]
            : []),
        ],
      },
    };
  },
};

/** 1 日の平均の回数。先週と違うときは、そちらのカードで伝える */
const dailyCount: HighlightCard<CountInput> = {
  kind: "poopDailyCount",
  group: "habit",
  recordTypes: ["poop"],
  evaluate({ week, current, previousCount, isRecordedAllWeek }) {
    if (
      !isRecordedAllWeek ||
      (previousCount !== null && isChanged(current.length, previousCount))
    ) {
      return null;
    }
    const average = Math.round((current.length / DAYS_PER_WEEK) * 10) / 10;
    const recordsByDay = Map.groupBy(current, ({ occurredAt }) =>
      localDateKey(getNaiveLocalDateParts(occurredAt)),
    );
    return {
      recordedAt: current[current.length - 1].occurredAt,
      text: `1日平均${formatCount(average, "回")}です。`,
      chart: {
        type: "column",
        columns: daysInPeriod(week).map((day) => {
          const count = recordsByDay.get(localDateKey(day))?.length ?? 0;
          return {
            label: formatWeekday(day),
            value: count,
            valueText: formatCount(count, "回"),
            isEmphasized: compareLocalDate(day, week.to) === 0,
          };
        }),
        average: null,
        note: null,
      },
    };
  },
};

/** うんちのハイライトのうち、7 日の回数と量から決めるもの */
export const POOP_COUNT_HIGHLIGHTS = defineHighlightSet<CountInput>(
  ({ poopRecords }, { today }) => {
    const yesterday = addDays(today, -1);
    const week = recentPeriod(yesterday, DAYS_PER_WEEK);
    const previousWeek = recentPeriod(yesterday, DAYS_PER_WEEK, 1);
    const recordsIn = (period: Period) =>
      poopRecords.filter(({ occurredAt }) => isInPeriod(occurredAt, period));
    const current = recordsIn(week);
    if (current.length === 0) {
      return null;
    }
    // 記録を始めた週は 7 日分がそろっていないため、平均にも、先週との比較にも使わない
    const firstDay = getNaiveLocalDateParts(poopRecords[0].occurredAt);
    const isRecordedAll = ({ from }: Period) =>
      compareLocalDate(firstDay, from) <= 0;
    const previousCount = recordsIn(previousWeek).length;
    return {
      week,
      current,
      previousCount:
        previousCount > 0 && isRecordedAll(previousWeek) ? previousCount : null,
      isRecordedAllWeek: isRecordedAll(week),
    };
  },
  [weekCountChanged, unusualAmount, dailyCount],
);

function isChanged(count: number, previousCount: number): boolean {
  return Math.abs(count - previousCount) >= MIN_WEEK_DIFFERENCE;
}
