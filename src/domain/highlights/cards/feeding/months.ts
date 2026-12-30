import {
  addDays,
  type LocalDate,
  localDateKey,
} from "@/domain/notifications/rules/localDate";
import { findSingleTop, recentMonths } from "../../calculations";
import { defineHighlightSet, type HighlightCard } from "../../definition";
import { FEEDING_MONTHS, type FeedingMonth } from "../../sources";
import { MIN_RECORDED_DAYS } from "../../weeklyAmounts";
import { formatKcal } from "./dailyTotals";

/** 月を比べるのに要る、記録のある月の数 */
const MIN_RECORDED_MONTHS = 6;

type MonthInput = {
  /** きのうの月までの 1 年。古い順。記録が足りない月の `record` は null */
  months: readonly { month: LocalDate; record: FeedingMonth | null }[];
};

/** この 1 年で、カロリーがいちばん多かった月 */
const topMonth: HighlightCard<MonthInput> = {
  kind: "feedingTopMonth",
  group: "habit",
  recordTypes: ["feeding"],
  evaluate({ months }) {
    const records = months.flatMap(({ record }) => record ?? []);
    if (records.length < MIN_RECORDED_MONTHS) {
      return null;
    }
    const top = findSingleTop(records, ({ averageKcal }) =>
      Math.round(averageKcal),
    );
    if (!top) {
      return null;
    }
    return {
      recordedAt: records[records.length - 1].latestAt,
      text: `この1年は、${Number(top.month.slice(5))}月のカロリーがいちばん多めでした。`,
      chart: {
        type: "column",
        columns: months.map(({ month, record }) => ({
          label: `${month.month}月`,
          value: record?.averageKcal ?? null,
          valueText: record && formatKcal(record.averageKcal),
          isEmphasized: record === top,
        })),
        average: null,
        note: null,
      },
    };
  },
};

/** ごはんのハイライトのうち、1 年の月ごとのカロリーから決めるもの */
export const FEEDING_MONTH_HIGHLIGHTS = defineHighlightSet<MonthInput>(
  ({ feedingMonths }, { today }) => {
    // 7 日の平均と同じく、数日だけの記録を、その月のふだんの量とは言わない
    const recordOf = new Map(
      feedingMonths
        .filter(({ dayCount }) => dayCount >= MIN_RECORDED_DAYS)
        .map((record) => [record.month, record]),
    );
    return {
      months: recentMonths(addDays(today, -1), FEEDING_MONTHS).map((month) => ({
        month,
        record: recordOf.get(localDateKey(month).slice(0, 7)) ?? null,
      })),
    };
  },
  [topMonth],
);
