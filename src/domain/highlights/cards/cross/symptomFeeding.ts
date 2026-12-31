import {
  addDays,
  type LocalDate,
  localDateKey,
} from "@/domain/notifications/rules/localDate";
import { pairComparisonChart } from "../../bars";
import {
  daysInPeriod,
  differenceRatio,
  latestOf,
  recentPeriod,
} from "../../calculations";
import { defineHighlightSet, type HighlightCard } from "../../definition";
import { quoteNames } from "../../labels";
import {
  averageAmount,
  type DailyAmounts,
  describeDifference,
  recordedDaysIn,
} from "../../weeklyAmounts";
import {
  type CalorieDay,
  formatKcal,
  toDailyCalories,
} from "../feeding/dailyTotals";
import { type SymptomWithHistory, toSymptoms } from "../symptom/symptoms";

/** 症状が始まる前の、比べる日数 */
const DAYS_BEFORE = 14;
/** 症状が始まった日から、伝える日数。長く続く症状では、始まる前のカロリーが、今と比べる相手にならない */
const SHOWN_DAYS = 30;
/** 違いを伝えるのに要る、カロリーの差の割合 */
const MIN_DIFFERENCE_RATIO = 0.1;

type SymptomFeedingInput = {
  /** 解消していない症状。同じ日に始まったものをまとめ、始まった日の新しい順に並べる */
  starts: readonly { day: LocalDate; symptoms: SymptomWithHistory[] }[];
  calories: DailyAmounts<CalorieDay>;
};

/** 症状が始まる前と後で、カロリーが違う */
const caloriesSinceOnset: HighlightCard<SymptomFeedingInput> = {
  kind: "symptomFeedingCalories",
  group: "attention",
  recordTypes: ["symptom", "feeding"],
  evaluate({ starts, calories }, { today }) {
    const [change] = starts
      .flatMap(({ day, symptoms }) => {
        // 始まった日は前と後が混ざるため、途中のきょうは少なく見えるため、どちらにも入れない
        const after = recordedDaysIn(calories, {
          from: addDays(day, 1),
          to: addDays(today, -1),
        });
        const before = recordedDaysIn(calories, {
          from: addDays(day, -DAYS_BEFORE),
          to: addDays(day, -1),
        });
        if (!after || !before) {
          return [];
        }
        const kcal = averageAmount(after.map((item) => item.kcal));
        const kcalBefore = averageAmount(before.map((item) => item.kcal));
        return {
          symptoms,
          kcal,
          kcalBefore,
          ratio: Math.abs(differenceRatio(kcal, kcalBefore) ?? 0),
          latestAt: latestOf(after.map(({ latestAt }) => latestAt)),
        };
      })
      .filter(({ ratio }) => ratio >= MIN_DIFFERENCE_RATIO)
      .sort((a, b) => b.ratio - a.ratio);
    if (!change) {
      return null;
    }
    const { symptoms, kcal, kcalBefore, latestAt } = change;
    return {
      recordedAt: latestAt,
      text: `${quoteNames(symptoms)}が始まってから、カロリーが1日${describeDifference(kcal, kcalBefore, formatKcal)}です。`,
      chart: pairComparisonChart(
        ["始まった後", kcal],
        ["始まる前", kcalBefore],
        formatKcal,
      ),
    };
  },
};

/** 症状とごはんをまたぐハイライト */
export const SYMPTOM_FEEDING_HIGHLIGHTS =
  defineHighlightSet<SymptomFeedingInput>(
    (sources, { today }) => {
      const symptomsByStart = Map.groupBy(
        toSymptoms(sources).filter(
          // 始まった日がわからなければ、前と後に分けられない
          ({ status, isStartKnown }) => status !== "resolved" && isStartKnown,
        ),
        ({ startDay }) => localDateKey(startDay),
      );
      const starts = daysInPeriod(recentPeriod(today, SHOWN_DAYS))
        .reverse()
        .flatMap((day) => {
          const symptoms = symptomsByStart.get(localDateKey(day));
          return symptoms ? { day, symptoms } : [];
        });
      return starts.length > 0
        ? { starts, calories: toDailyCalories(sources) }
        : null;
    },
    [caloriesSinceOnset],
  );
