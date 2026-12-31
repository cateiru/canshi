import {
  type LocalDate,
  localDateToUtcMidnight,
} from "@/domain/notifications/rules/localDate";
import { daysBar } from "./bars";
import { toDays, usualInterval } from "./calculations";
import type {
  HighlightComparisonChart,
  HighlightProgressChart,
} from "./charts";
import type { HighlightContent } from "./definition";
import { formatCount, formatMonthDay } from "./labels";

/*
 * 「前回から何日たったか」を、ふだんの間隔と比べる計算と、カードの中身
 */

/**
 * ふだんの間隔の日数。`days` には、記録のある日を古い順に、重複なしで渡す（`distinctDays`）。同じ日に何度も記録しても、
 * 間隔が 0 日にならないようにするため。記録のある日が 3 日に満たなければ null
 */
export function usualDaysBetween(days: readonly LocalDate[]): number | null {
  const interval = usualInterval(days.map(localDateToUtcMidnight));
  return interval === null ? null : toDays(interval);
}

/** 前回からの日数と、ふだんの間隔を比べる、2 本の横棒 */
export function intervalComparisonChart(
  elapsedDays: number,
  usualDays: number,
): HighlightComparisonChart {
  return {
    type: "comparison",
    groups: [
      {
        title: null,
        bars: [
          daysBar("今回", elapsedDays, true),
          daysBar("ふだん", usualDays, false),
        ],
      },
    ],
    note: null,
  };
}

/** 「前回から9日。いつもの間隔より5日長めです」の中身。`usualDays` を過ぎているときに使う */
export function intervalExceededContent(
  elapsedDays: number,
  usualDays: number,
): Pick<HighlightContent, "text" | "chart"> {
  return {
    text: `前回から${formatCount(elapsedDays, "日")}。いつもの間隔より${formatCount(elapsedDays - usualDays, "日")}長めです。`,
    chart: intervalComparisonChart(elapsedDays, usualDays),
  };
}

/**
 * 前回（`latest`）からふだんの間隔までの、進み具合の線。ふだんの間隔がわからないとき・もう過ぎたときは、線の終わりに
 * する日がないため null
 */
export function usualIntervalProgressChart(
  latest: LocalDate,
  elapsedDays: number,
  usualDays: number | null,
): HighlightProgressChart | null {
  return usualDays !== null && elapsedDays <= usualDays
    ? {
        type: "progress",
        startLabel: formatMonthDay(latest),
        currentLabel: "きょう",
        endLabel: `いつも ${formatCount(usualDays, "日")}`,
        progress: elapsedDays / usualDays,
      }
    : null;
}
