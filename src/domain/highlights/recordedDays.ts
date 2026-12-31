import {
  getNaiveLocalDateParts,
  type LocalDate,
} from "@/domain/notifications/rules/localDate";
import {
  isInPeriod,
  markDays,
  type Period,
  recentPeriod,
} from "./calculations";
import type { HighlightDayChart } from "./charts";
import type { HighlightContent } from "./definition";
import { formatCount, formatMonthDay } from "./labels";

/** きょうまでの `period` の、記録（`ats`）のある日に印を付けた、日ごとの帯。`ats` は期間の中のものだけを渡す */
export function recordedDaysChart(
  period: Period,
  ats: readonly Date[],
): HighlightDayChart {
  const days = markDays(period, ats);
  const markedDays = days.filter(({ isMarked }) => isMarked);
  return {
    type: "day",
    days,
    startLabel: formatMonthDay(period.from),
    endLabel: "きょう",
    // 2 日以上あるときは、どの印の日付かわからなくなるため付けない
    markedLabel:
      markedDays.length === 1
        ? formatMonthDay(getNaiveLocalDateParts(ats[0]))
        : null,
  };
}

/**
 * きょうまでの `days` 日に、`subject`（「血が混じったうんち」など）が何回あったかを、日ごとの帯と一緒に伝えるカードの中身。
 * `ats` は記録の日時で、古い順に渡す。期間の中に `minCount` 回に満たなければ null
 */
export function recordedDaysContent(
  subject: string,
  ats: readonly Date[],
  today: LocalDate,
  days: number,
  minCount = 1,
): HighlightContent | null {
  const period = recentPeriod(today, days);
  const recent = ats.filter((at) => isInPeriod(at, period));
  const latestAt = recent.at(-1);
  if (!latestAt || recent.length < minCount) {
    return null;
  }
  return {
    recordedAt: latestAt,
    text: `${subject}が、この${formatCount(days, "日")}で${formatCount(recent.length, "回")}ありました。`,
    chart: recordedDaysChart(period, recent),
  };
}
