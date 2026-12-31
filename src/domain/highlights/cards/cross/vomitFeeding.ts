import {
  addDays,
  compareLocalDate,
  getNaiveLocalDateParts,
  localDateKey,
} from "@/domain/notifications/rules/localDate";
import { pairComparisonChart } from "../../bars";
import {
  daysInPeriod,
  isChangedBy,
  isInPeriod,
  latestOf,
  recentPeriod,
} from "../../calculations";
import { countSquaresChart } from "../../countSquares";
import { defineHighlightSet, type HighlightCard } from "../../definition";
import { formatCount } from "../../labels";
import { CALORIE_DAYS, type HighlightVomitRecord } from "../../sources";
import {
  averageAmount,
  type DailyAmounts,
  describeDifference,
  MIN_RECORDED_DAYS,
} from "../../weeklyAmounts";
import {
  type CalorieDay,
  formatKcal,
  toDailyCalories,
} from "../feeding/dailyTotals";

const MS_PER_HOUR = 60 * 60 * 1000;

/** ごはんのすぐ後が多いと伝えるのに要る、嘔吐の回数 */
const MIN_VOMIT_COUNT = 3;
/** ごはんのすぐ後が多いと伝えるのに要る、嘔吐に占める割合 */
const MIN_SOON_SHARE = 0.5;
/** カロリーを比べるのに要る、嘔吐した日の数 */
const MIN_VOMIT_DAYS = 3;
/** 違いを伝えるのに要る、カロリーの差の割合 */
const MIN_DIFFERENCE_RATIO = 0.1;

type VomitFeedingInput = {
  /** すべての嘔吐の記録。古い順で、1 つ以上ある */
  vomitRecords: readonly HighlightVomitRecord[];
  calories: DailyAmounts<CalorieDay>;
};

/** 嘔吐の半分以上が、ごはんのすぐ後だった */
const soonAfterMeal: HighlightCard<VomitFeedingInput> = {
  kind: "vomitFeedingSoonAfterMeal",
  group: "attention",
  recordTypes: ["vomit", "feeding"],
  evaluate({ vomitRecords }, { today }) {
    const period = recentPeriod(today, CALORIE_DAYS);
    const recent = vomitRecords.filter(({ occurredAt }) =>
      isInPeriod(occurredAt, period),
    );
    const soonCount = recent.filter(isSoonAfterMeal).length;
    if (
      recent.length < MIN_VOMIT_COUNT ||
      soonCount < recent.length * MIN_SOON_SHARE
    ) {
      return null;
    }
    const total = formatCount(recent.length, "回");
    const soon = formatCount(soonCount, "回");
    const otherCount = recent.length - soonCount;
    return {
      recordedAt: recent[recent.length - 1].occurredAt,
      text:
        otherCount === 0
          ? `嘔吐した${total}すべてが、ごはんから1時間以内でした。`
          : `嘔吐した${total}のうち${soon}は、ごはんから1時間以内でした。`,
      chart: countSquaresChart(
        soonCount,
        otherCount,
        [
          `塗りは1時間以内 ${soon}`,
          // ごはんの記録がなく、食後かどうかがわからないものも入る
          ...(otherCount > 0
            ? [`枠はそれ以外 ${formatCount(otherCount, "回")}`]
            : []),
        ].join("、"),
      ),
    };
  },
};

/** 嘔吐した日と、ほかの日で、カロリーが違う */
const vomitDayCalories: HighlightCard<VomitFeedingInput> = {
  kind: "vomitFeedingDayCalories",
  group: "habit",
  recordTypes: ["vomit", "feeding"],
  evaluate({ vomitRecords, calories }, { today }) {
    const period = recentPeriod(addDays(today, -1), CALORIE_DAYS);
    const vomitDays = new Set(
      vomitRecords.map(({ occurredAt }) =>
        localDateKey(getNaiveLocalDateParts(occurredAt)),
      ),
    );
    // 嘔吐の記録を始める前は、嘔吐しなかったのか、記録していなかったのかがわからない
    const firstDay = getNaiveLocalDateParts(vomitRecords[0].occurredAt);
    const known = daysInPeriod(period)
      .filter((day) => compareLocalDate(day, firstDay) >= 0)
      .map(localDateKey)
      .flatMap((date) => {
        const day = calories.get(date);
        return day ? { ...day, hasVomited: vomitDays.has(date) } : [];
      });
    const vomited = known.filter(({ hasVomited }) => hasVomited);
    const others = known.filter(({ hasVomited }) => !hasVomited);
    if (vomited.length < MIN_VOMIT_DAYS || others.length < MIN_RECORDED_DAYS) {
      return null;
    }
    const kcal = averageAmount(vomited.map((day) => day.kcal));
    const otherKcal = averageAmount(others.map((day) => day.kcal));
    if (!isChangedBy(MIN_DIFFERENCE_RATIO, kcal, otherKcal)) {
      return null;
    }
    return {
      recordedAt: latestOf(known.map(({ latestAt }) => latestAt)),
      text: `嘔吐した日は、カロリーが平均${describeDifference(kcal, otherKcal, formatKcal)}でした。`,
      chart: pairComparisonChart(
        ["嘔吐した日", kcal],
        ["ほかの日", otherKcal],
        formatKcal,
      ),
    };
  },
};

/** 嘔吐とごはんをまたぐハイライト */
export const VOMIT_FEEDING_HIGHLIGHTS = defineHighlightSet<VomitFeedingInput>(
  (sources) =>
    sources.vomitRecords.length > 0
      ? {
          vomitRecords: sources.vomitRecords,
          calories: toDailyCalories(sources),
        }
      : null,
  [soonAfterMeal, vomitDayCalories],
);

/** ごはんから 1 時間以内か。ごはんと同じ時刻と、ちょうど 1 時間後を含む */
function isSoonAfterMeal({
  occurredAt,
  lastFedAt,
}: HighlightVomitRecord): boolean {
  return (
    lastFedAt !== null &&
    occurredAt.getTime() - lastFedAt.getTime() <= MS_PER_HOUR
  );
}
