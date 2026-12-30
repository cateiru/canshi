import {
  addMonths,
  compareLocalDate,
  getNaiveLocalDateParts,
  type LocalDate,
} from "@/domain/notifications/rules/localDate";
import { findSingleTop, recentMonths } from "../../calculations";
import { defineHighlightSet, type HighlightCard } from "../../definition";
import { formatCount } from "../../labels";
import { HIGHLIGHT_MONTHS } from "../../sources";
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
    const months = recentMonths(today, HIGHLIGHT_MONTHS).map((month) => ({
      month,
      count: days.filter((day) => isSameMonth(day, month)).length,
      // 記録を始める前の月は、0 回とは言えない
      isRecorded: compareLocalDate({ ...firstDay, day: 1 }, month) <= 0,
    }));
    const total = months.reduce((sum, { count }) => sum + count, 0);
    const top = findSingleTop(months, ({ count }) => count);
    if (total < MIN_YEAR_COUNT || !top) {
      return null;
    }
    return {
      recordedAt: ats[ats.length - 1],
      text: `この1年は、${top.month.month}月がいちばん多めでした。`,
      chart: {
        type: "column",
        columns: months.map((item) => ({
          label: `${item.month.month}月`,
          value: item.isRecorded ? item.count : null,
          valueText: item.isRecorded ? formatCount(item.count, "回") : null,
          isEmphasized: item === top,
        })),
        average: null,
        note: null,
      },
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

function isSameMonth(a: LocalDate, b: LocalDate): boolean {
  return a.year === b.year && a.month === b.month;
}
