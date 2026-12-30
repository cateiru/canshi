import { defineHighlightSet, type HighlightCard } from "../../definition";
import { formatMilliliters } from "../../labels";
import { topMonthContent } from "../../monthlyAmounts";
import type { MonthlyAverage } from "../../sources";

/** この 1 年で、1 日に飲んだ量がいちばん多かった月 */
const topMonth: HighlightCard<readonly MonthlyAverage[]> = {
  kind: "waterTopMonth",
  group: "habit",
  recordTypes: ["water"],
  evaluate: (waterMonths, { today }) =>
    topMonthContent(
      waterMonths,
      today,
      formatMilliliters,
      (month) => `この1年は、${month}がいちばん多めでした。`,
    ),
};

/** 水のハイライトのうち、1 年の月ごとの飲んだ量から決めるもの */
export const WATER_MONTH_HIGHLIGHTS = defineHighlightSet(
  ({ waterMonths }) => waterMonths,
  [topMonth],
);
