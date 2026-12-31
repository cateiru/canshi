import {
  addDays,
  compareLocalDate,
  diffDays,
  type LocalDate,
  localDateKey,
} from "@/domain/notifications/rules/localDate";
import { isChangedBy, latestOf, recentPeriod } from "../../calculations";
import type { HighlightLineChart } from "../../charts";
import { defineHighlightSet, type HighlightCard } from "../../definition";
import { formatMonthDay } from "../../labels";
import type { MonthlyAverage } from "../../sources";
import {
  averageAmount,
  DAYS_PER_WEEK,
  type DailyAmounts,
  formatWeeksAgo,
  recordedDaysIn,
} from "../../weeklyAmounts";
import {
  type CalorieDay,
  formatKcal,
  toDailyCalories,
} from "../feeding/dailyTotals";
import {
  describeChange,
  findMonthAgo,
  isKittenGrowth,
  toWeightInput,
  type Weight,
  type WeightInput,
  weightLineChart,
} from "../weight/weights";
import { perKilogramContent } from "./perKilogram";

/** 今週と比べる、1 か月前の週 */
const MONTH_AGO_WEEKS = 4;
/** 1 か月のあいだの変化とみなす、2 回の測定の間の日数 */
const MIN_WEIGHT_INTERVAL_DAYS = 14;
/** カロリーが変わったとみなす割合。これより小さければ「ほぼ同じ」とする。先週との比較に合わせる */
const CALORIE_CHANGE_RATIO = 0.05;
/** 体重が変わったとみなす割合。これより小さければ「ほぼ同じ」とする */
const WEIGHT_CHANGE_RATIO = 0.02;

type FeedingWeightInput = {
  calories: DailyAmounts<CalorieDay>;
  feedingMonths: readonly MonthlyAverage[];
  weight: WeightInput;
};

/** 7 日間の、1 日あたりのカロリー */
type CalorieWeek = {
  /** きのうで終わる 7 日（今週）なら 0 */
  weeksAgo: number;
  lastDay: LocalDate;
  kcal: number;
  latestAt: Date;
};

/** この 1 か月で、カロリーと体重の片方だけが変わった */
const monthOneSideChanged: HighlightCard<FeedingWeightInput> = {
  kind: "feedingWeightMonthOneSideChanged",
  group: "difference",
  recordTypes: ["feeding", "weight"],
  evaluate({ calories, weight }, { cat, today }) {
    const weeks = listCalorieWeeks(calories, today);
    const firstWeek = weeks.at(0);
    const lastWeek = weeks.at(-1);
    const { days, latest } = weight;
    const monthAgo = findMonthAgo(weight, today);
    if (
      firstWeek?.weeksAgo !== MONTH_AGO_WEEKS ||
      lastWeek?.weeksAgo !== 0 ||
      // 0kcal からの変化は、割合にできない
      firstWeek.kcal === 0 ||
      !monthAgo ||
      diffDays(latest.day, monthAgo.day) < MIN_WEIGHT_INTERVAL_DAYS
    ) {
      return null;
    }
    const isCalorieChanged = isChangedBy(
      CALORIE_CHANGE_RATIO,
      lastWeek.kcal,
      firstWeek.kcal,
    );
    const isWeightChanged = isChangedBy(
      WEIGHT_CHANGE_RATIO,
      latest.grams,
      monthAgo.grams,
    );
    if (
      isCalorieChanged === isWeightChanged ||
      (isWeightChanged && isKittenGrowth(monthAgo, latest, cat.birthDate))
    ) {
      return null;
    }
    const difference = lastWeek.kcal - firstWeek.kcal;
    return {
      recordedAt: latestOf([lastWeek.latestAt, latest.at]),
      // 1 か月前の測定が前回の測定でもあるときは、「前回より」と同じ変化を伝えることになる
      hides:
        isWeightChanged && days.at(-2) === monthAgo
          ? [{ kind: "weightSincePrevious" }]
          : undefined,
      text: isWeightChanged
        ? `カロリーはほぼ同じで、体重が${describeChange(monthAgo, latest)}。`
        : `体重はほぼ同じで、カロリーが1日${formatKcal(Math.abs(difference))}${difference > 0 ? "増えました" : "減りました"}。`,
      chart: {
        type: "line",
        lines: [
          calorieLine(weeks),
          weightLine(days.slice(days.indexOf(monthAgo)), today),
        ],
      },
    };
  },
};

/** 体重 1kg あたりの、1 日のカロリー */
const caloriesPerKilogram: HighlightCard<FeedingWeightInput> = {
  kind: "feedingWeightCaloriesPerKilogram",
  group: "habit",
  recordTypes: ["feeding", "weight"],
  evaluate: ({ feedingMonths, weight }, { today }) =>
    perKilogramContent(
      feedingMonths,
      weight,
      today,
      formatKcal,
      (kcal) => `カロリーは、体重1kgあたり1日${kcal}です。`,
    ),
};

/** ごはんと体重をまたぐハイライト */
export const FEEDING_WEIGHT_HIGHLIGHTS = defineHighlightSet<FeedingWeightInput>(
  (sources) => {
    const weight = toWeightInput(sources.weightRecords);
    return (
      weight && {
        calories: toDailyCalories(sources),
        feedingMonths: sources.feedingMonths,
        weight,
      }
    );
  },
  [monthOneSideChanged, caloriesPerKilogram],
);

/** 1 か月前の週から今週までの、週ごとのカロリー。古い順。記録が 5 日に満たない週は含まない */
function listCalorieWeeks(
  calories: DailyAmounts<CalorieDay>,
  today: LocalDate,
): CalorieWeek[] {
  return Array.from({ length: MONTH_AGO_WEEKS + 1 }, (_, index) => {
    const weeksAgo = MONTH_AGO_WEEKS - index;
    const week = recentPeriod(addDays(today, -1), DAYS_PER_WEEK, weeksAgo);
    const days = recordedDaysIn(calories, week);
    return (
      days && {
        weeksAgo,
        lastDay: week.to,
        kcal: averageAmount(days.map(({ kcal }) => kcal)),
        latestAt: latestOf(days.map(({ latestAt }) => latestAt)),
      }
    );
  }).filter((week) => week !== null);
}

function calorieLine(
  weeks: readonly CalorieWeek[],
): HighlightLineChart["lines"][number] {
  return {
    title: "カロリー（1日）",
    points: weeks.map(({ lastDay, kcal }) => ({
      date: localDateKey(lastDay),
      value: kcal,
      valueText: formatKcal(kcal),
    })),
    startLabel: formatWeeksAgo(MONTH_AGO_WEEKS),
    endLabel: formatWeeksAgo(0),
    band: null,
  };
}

function weightLine(
  days: readonly Weight[],
  today: LocalDate,
): HighlightLineChart["lines"][number] {
  const lastDay = days[days.length - 1].day;
  const [line] = weightLineChart(
    days,
    formatMonthDay(days[0].day),
    compareLocalDate(lastDay, today) === 0 ? "きょう" : formatMonthDay(lastDay),
  ).lines;
  return { ...line, title: "体重" };
}
