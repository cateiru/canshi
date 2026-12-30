import { defineHighlightSet, type HighlightCard } from "../../definition";
import { topMonthContent } from "../../monthlyAmounts";
import type { MonthlyAverage } from "../../sources";
import { formatKcal } from "./dailyTotals";

/** この 1 年で、カロリーがいちばん多かった月 */
const topMonth: HighlightCard<readonly MonthlyAverage[]> = {
  kind: "feedingTopMonth",
  group: "habit",
  recordTypes: ["feeding"],
  evaluate: (feedingMonths, { today }) =>
    topMonthContent(
      feedingMonths,
      today,
      formatKcal,
      (month) => `この1年は、${month}のカロリーがいちばん多めでした。`,
    ),
};

/** ごはんのハイライトのうち、1 年の月ごとのカロリーから決めるもの */
export const FEEDING_MONTH_HIGHLIGHTS = defineHighlightSet(
  ({ feedingMonths }) => feedingMonths,
  [topMonth],
);
