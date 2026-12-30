import {
  addMonths,
  compareLocalDate,
  getNaiveLocalDateParts,
} from "@/domain/notifications/rules/localDate";
import { findSingleTop } from "../../calculations";
import { defineHighlightSet, type HighlightCard } from "../../definition";
import {
  countByMonth,
  monthlyCountChart,
  sumCounts,
} from "../../monthlyCounts";
import { usualTimeContent } from "../../usualTimes";

/** 月ごとの回数を比べるのに要る、記録を始めてからの月の数 */
const MIN_RECORDED_MONTHS = 6;
/** 月ごとの回数を比べるのに要る、合わせた回数 */
const MIN_YEAR_COUNT = 6;

/** 嘔吐の多い時間帯 */
const usualTime: HighlightCard<readonly Date[]> = {
  kind: "vomitUsualTime",
  group: "habit",
  recordTypes: ["vomit"],
  evaluate: (ats, { today }) =>
    usualTimeContent(ats, today, { days: 90, minRecords: 5 }),
};

/** この 1 年で、嘔吐がいちばん多かった月 */
const topMonth: HighlightCard<readonly Date[]> = {
  kind: "vomitTopMonth",
  group: "habit",
  recordTypes: ["vomit"],
  evaluate(ats, { today }) {
    const days = ats.map(getNaiveLocalDateParts);
    const [firstDay] = days;
    if (
      compareLocalDate(firstDay, addMonths(today, -MIN_RECORDED_MONTHS)) > 0
    ) {
      return null;
    }
    const months = countByMonth(days, firstDay, today);
    const top = findSingleTop(months, ({ count }) => count);
    if (sumCounts(months) < MIN_YEAR_COUNT || !top) {
      return null;
    }
    return {
      recordedAt: ats[ats.length - 1],
      text: `この1年は、${top.month.month}月がいちばん多めでした。`,
      chart: monthlyCountChart(months, (month) => month === top),
    };
  },
};

/** 嘔吐のハイライトのうち、時刻と月の傾向を伝えるもの。すべての記録の日時（古い順で、1 つ以上ある）から決める */
export const VOMIT_TREND_HIGHLIGHTS = defineHighlightSet<readonly Date[]>(
  ({ vomitRecords }) =>
    vomitRecords.length > 0
      ? vomitRecords.map(({ occurredAt }) => occurredAt)
      : null,
  [usualTime, topMonth],
);
