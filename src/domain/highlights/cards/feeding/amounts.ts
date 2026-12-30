import { addDays, localDateKey } from "@/domain/notifications/rules/localDate";
import { daysInPeriod, type Period, recentPeriod } from "../../calculations";
import { defineHighlightSet, type HighlightCard } from "../../definition";
import { formatMilliliters } from "../../labels";
import { MIN_RECORDED_DAYS, weekColumnChart } from "../../weeklyAmounts";
import {
  averageOfWeek,
  type FeedingAmounts,
  type FeedingDailyTotals,
  formatGrams,
  toDailyTotals,
} from "./dailyTotals";

type AmountInput = {
  totals: FeedingDailyTotals;
  /** きのうで終わる 7 日 */
  week: Period;
  /** 7 日の、1 日あたりの平均 */
  average: FeedingAmounts;
};

/** ほとんど毎日、ごはんを残している */
const leftover: HighlightCard<AmountInput> = {
  kind: "feedingLeftover",
  group: "habit",
  recordTypes: ["feeding"],
  evaluate({ totals, week, average }) {
    // 残した量は、入力しなければ 0g になる。1 日だけ多く残したときに「1日平均」と伝えないよう、残した日を数える
    const isUsual = isOnMostDays(
      totals,
      week,
      ({ leftoverG }) => leftoverG !== null && leftoverG > 0,
    );
    if (!isUsual || !average.leftoverG) {
      return null;
    }
    return {
      recordedAt: average.latestAt,
      text: `残した量は、1日平均${formatGrams(average.leftoverG)}です。`,
      chart: weekColumnChart(
        totals,
        week,
        "leftoverG",
        average.leftoverG,
        null,
      ),
    };
  },
};

/** ほとんど毎日、ml の商品を飲んでいる */
const drink: HighlightCard<AmountInput> = {
  kind: "feedingDrink",
  group: "habit",
  recordTypes: ["feeding"],
  evaluate({ totals, week, average }) {
    // すべて残した日は、記録があっても飲んでいない
    const isUsual = isOnMostDays(
      totals,
      week,
      ({ intakeMl }) => intakeMl !== null && intakeMl > 0,
    );
    if (!isUsual || !average.intakeMl) {
      return null;
    }
    return {
      recordedAt: average.latestAt,
      text: `スープやミルクを、1日平均${formatMilliliters(average.intakeMl)}飲んでいます。`,
      chart: weekColumnChart(totals, week, "intakeMl", average.intakeMl, null),
    };
  },
};

/** ごはんのハイライトのうち、7 日の残した量・飲んだ量から決めるもの */
export const FEEDING_AMOUNT_HIGHLIGHTS = defineHighlightSet<AmountInput>(
  ({ feedingRecords }, { today }) => {
    const totals = toDailyTotals(feedingRecords);
    const week = recentPeriod(addDays(today, -1), 7);
    const average = averageOfWeek(totals, week);
    return average && { totals, week, average };
  },
  [leftover, drink],
);

/** 7 日のうち 5 日以上が、条件に当てはまるか */
function isOnMostDays(
  totals: FeedingDailyTotals,
  week: Period,
  matches: (amounts: FeedingAmounts) => boolean,
): boolean {
  const matched = daysInPeriod(week).filter((day) => {
    const amounts = totals.get(localDateKey(day));
    return amounts !== undefined && matches(amounts);
  });
  return matched.length >= MIN_RECORDED_DAYS;
}
