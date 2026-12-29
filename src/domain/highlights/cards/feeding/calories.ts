import {
  addDays,
  type LocalDate,
  localDateKey,
} from "@/domain/notifications/rules/localDate";
import { differenceRatio, recentPeriod } from "../../calculations";
import type { HighlightChartValue } from "../../charts";
import { defineHighlightSet, type HighlightCard } from "../../definition";
import {
  averageOfWeek,
  type FeedingAmounts,
  type FeedingDailyTotals,
  formatGrams,
  formatKcal,
  intakeNote,
  toDailyTotals,
  weekColumnChart,
} from "./dailyTotals";

const DAYS_PER_WEEK = 7;

type CalorieInput = {
  totals: FeedingDailyTotals;
  /** 途中のきょうを入れると少なく見えるため、どのカードも、きのうまでの日で比べる */
  yesterday: LocalDate;
  /** 週ごとの 1 日の平均。きのうで終わる 7 日（今週）・先週・2 週前・3 週前の順。記録が足りない週は null */
  weeks: readonly (FeedingAmounts | null)[];
  weekChange: WeekChange | null;
};

/** 今週と先週の違い。同じ週を比べるカードが 2 枚以上出ないよう、どれを出すかを `type` で 1 つに決める */
type WeekChange = {
  type:
    | "calories"
    /** 食べた量は変わらず、カロリーだけが変わった。商品を変えたときなど */
    | "caloriesOnly"
    | "unchanged";
  current: FeedingAmounts;
  previous: FeedingAmounts;
};

/** きのうのカロリーが、いつもと大きく違う */
const yesterdayCalories: HighlightCard<CalorieInput> = {
  kind: "feedingYesterdayCalories",
  group: "attention",
  recordTypes: ["feeding"],
  evaluate({ totals, yesterday }) {
    const target = totals.get(localDateKey(yesterday));
    const usual = averageOfWeek(
      totals,
      recentPeriod(addDays(yesterday, -1), DAYS_PER_WEEK),
    );
    if (!target || !usual) {
      return null;
    }
    const kcal = Math.round(target.kcal);
    if (!isChangedBy(0.25, kcal, usual.kcal)) {
      return null;
    }
    return {
      recordedAt: target.latestAt,
      text: `きのうのカロリーは${formatKcal(kcal)}で、いつもより${describeChange(kcal, usual.kcal)}でした。`,
      chart: weekColumnChart(
        totals,
        recentPeriod(yesterday, DAYS_PER_WEEK),
        "kcal",
        usual.kcal,
        intakeNote(target, "いつも", usual),
      ),
    };
  },
};

/** 週の平均が、3 週続けて同じ向きに変わった */
const calorieTrend: HighlightCard<CalorieInput> = {
  kind: "feedingCalorieTrend",
  group: "attention",
  recordTypes: ["feeding"],
  evaluate({ weeks }) {
    const recorded = weeks.filter((week) => week !== null);
    if (recorded.length < weeks.length) {
      return null;
    }
    const [current, ...previousWeeks] = recorded;
    const oldest = previousWeeks[previousWeeks.length - 1];
    // 新しい週から順に、1 つ前の週との差を並べる
    const changes = previousWeeks.map(
      ({ kcal }, index) => recorded[index].kcal - kcal,
    );
    const isDecreasing = changes.every((change) => change < 0);
    const isIncreasing = changes.every((change) => change > 0);
    if (
      !(isDecreasing || isIncreasing) ||
      !isChangedBy(0.1, current.kcal, oldest.kcal)
    ) {
      return null;
    }
    const labels = ["今週", "先週", "2週前", "3週前"];
    return {
      recordedAt: current.latestAt,
      text: `カロリーが、3週続けて${isDecreasing ? "減って" : "増えて"}います。`,
      chart: {
        type: "column",
        columns: recorded
          .map(({ kcal }, index) => ({
            label: labels[index],
            value: kcal,
            valueText: formatKcal(kcal),
            isEmphasized: index === 0,
          }))
          .reverse(),
        average: null,
        note: null,
      },
    };
  },
};

/** 先週より、カロリーが増えた・減った */
const weekCaloriesChanged: HighlightCard<CalorieInput> = {
  kind: "feedingWeekCaloriesChanged",
  group: "difference",
  recordTypes: ["feeding"],
  evaluate({ weekChange }) {
    if (weekChange?.type !== "calories") {
      return null;
    }
    const { current, previous } = weekChange;
    return {
      recordedAt: current.latestAt,
      text: `カロリーが、先週より1日${describeChange(current.kcal, previous.kcal)}です。`,
      chart: weekCaloriesChart(weekChange),
    };
  },
};

/** 先週と、カロリーがほとんど変わらない */
const weekCaloriesUnchanged: HighlightCard<CalorieInput> = {
  kind: "feedingWeekCaloriesUnchanged",
  group: "difference",
  recordTypes: ["feeding"],
  evaluate({ weekChange }) {
    if (weekChange?.type !== "unchanged") {
      return null;
    }
    return {
      recordedAt: weekChange.current.latestAt,
      placement: "last",
      text: "カロリーは、先週とほぼ同じです。",
      chart: weekCaloriesChart(weekChange),
    };
  },
};

/** 食べた量は先週と同じなのに、カロリーが変わった */
const weekCaloriesOnlyChanged: HighlightCard<CalorieInput> = {
  kind: "feedingWeekCaloriesOnlyChanged",
  group: "difference",
  recordTypes: ["feeding"],
  evaluate({ weekChange }) {
    if (weekChange?.type !== "caloriesOnly") {
      return null;
    }
    const { current, previous } = weekChange;
    return {
      recordedAt: current.latestAt,
      text: `食べた量は同じで、カロリーが1日${describeChange(current.kcal, previous.kcal)}です。`,
      chart: {
        type: "comparison",
        groups: [
          {
            title: "カロリー（1日）",
            bars: weekBars(weekChange, "kcal", formatKcal),
          },
          {
            title: "食べた量（1日）",
            bars: weekBars(weekChange, "intakeG", formatGrams),
          },
        ],
        note: null,
      },
    };
  },
};

/** 1 日の平均のカロリー。先週と比べるカードを出せるようになるまで、代わりに出す */
const dailyCalories: HighlightCard<CalorieInput> = {
  kind: "feedingDailyCalories",
  group: "habit",
  recordTypes: ["feeding"],
  evaluate({ totals, yesterday, weeks: [current, previous] }) {
    if (!current || previous || current.kcal === 0) {
      return null;
    }
    return {
      recordedAt: current.latestAt,
      text: `カロリーは、1日平均${formatKcal(current.kcal)}です。`,
      chart: weekColumnChart(
        totals,
        recentPeriod(yesterday, DAYS_PER_WEEK),
        "kcal",
        current.kcal,
        current.intakeG === null
          ? null
          : `食べた量は1日平均${formatGrams(current.intakeG)}`,
      ),
    };
  },
};

/** ごはんのハイライトのうち、週ごとのカロリーから決めるもの */
export const FEEDING_CALORIE_HIGHLIGHTS = defineHighlightSet<CalorieInput>(
  ({ feedingRecords }, { today }) => {
    if (feedingRecords.length === 0) {
      return null;
    }
    const totals = toDailyTotals(feedingRecords);
    const yesterday = addDays(today, -1);
    const weeks = [0, 1, 2, 3].map((weeksAgo) =>
      averageOfWeek(totals, recentPeriod(yesterday, DAYS_PER_WEEK, weeksAgo)),
    );
    return {
      totals,
      yesterday,
      weeks,
      weekChange: findWeekChange(weeks[0], weeks[1]),
    };
  },
  [
    yesterdayCalories,
    calorieTrend,
    weekCaloriesOnlyChanged,
    weekCaloriesChanged,
    weekCaloriesUnchanged,
    dailyCalories,
  ],
);

function findWeekChange(
  current: FeedingAmounts | null,
  previous: FeedingAmounts | null,
): WeekChange | null {
  // 先週が 0kcal なら、割合で比べられない
  if (!current || !previous || previous.kcal === 0) {
    return null;
  }
  // g の商品がない週どうしは、食べた量が同じとは言わない
  const isIntakeUnchanged =
    Boolean(previous.intakeG) &&
    !isChangedBy(0.05, current.intakeG ?? 0, previous.intakeG ?? 0);
  if (isIntakeUnchanged && isChangedBy(0.1, current.kcal, previous.kcal)) {
    return { type: "caloriesOnly", current, previous };
  }
  return {
    type: isChangedBy(0.05, current.kcal, previous.kcal)
      ? "calories"
      : "unchanged",
    current,
    previous,
  };
}

/** `base` から `ratio` 以上の割合で増えた・減ったか。`base` が 0 なら、割合にできないため false */
function isChangedBy(ratio: number, value: number, base: number): boolean {
  return Math.abs(differenceRatio(value, base) ?? 0) >= ratio;
}

/** 「16kcal少なめ」 */
function describeChange(kcal: number, baseKcal: number): string {
  return `${formatKcal(Math.abs(kcal - baseKcal))}${kcal < baseKcal ? "少なめ" : "多め"}`;
}

/** 今週と先週のカロリーを比べる横棒 */
function weekCaloriesChart(weekChange: WeekChange) {
  return {
    type: "comparison" as const,
    groups: [
      {
        title: null,
        bars: weekBars(weekChange, "kcal", formatKcal),
      },
    ],
    note: intakeNote(weekChange.current, "前の7日", weekChange.previous),
  };
}

function weekBars(
  { current, previous }: WeekChange,
  key: "kcal" | "intakeG",
  format: (value: number) => string,
): HighlightChartValue[] {
  const bar = (
    label: string,
    amounts: FeedingAmounts,
    isEmphasized: boolean,
  ) => {
    const value = amounts[key] ?? 0;
    return { label, value, valueText: format(value), isEmphasized };
  };
  return [bar("この7日", current, true), bar("前の7日", previous, false)];
}
