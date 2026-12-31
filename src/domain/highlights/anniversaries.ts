import {
  compareLocalDate,
  diffDays,
  type LocalDate,
} from "@/domain/notifications/rules/localDate";
import { addYears } from "./calculations";
import type { HighlightProgressChart } from "./charts";

/*
 * 誕生日・お迎え日のような、毎年の記念日の計算と、次の記念日までの進み具合の線
 */

/** 次の記念日と、その前の記念日 */
export type NextAnniversary = {
  /** 次の記念日で、何年になるか */
  years: number;
  /** 前の記念日。はじめの 1 年は、もとの日 */
  previousDay: LocalDate;
  /** 次の記念日。きょうが記念日なら、きょう */
  day: LocalDate;
  /** 次の記念日までの日数。きょうが記念日なら 0 */
  restDays: number;
};

/** `firstDay` から 1 年ごとの記念日のうち、きょうか、その後のいちばん近いもの。`firstDay` は、きょうか、それより前の日にする */
export function findNextAnniversary(
  firstDay: LocalDate,
  today: LocalDate,
): NextAnniversary {
  const yearsOfToday = today.year - firstDay.year;
  const isPassed =
    compareLocalDate(addYears(firstDay, yearsOfToday), today) < 0;
  // もとの日そのものは記念日ではないため、その日のうちは 1 年後を返す
  const years = Math.max(isPassed ? yearsOfToday + 1 : yearsOfToday, 1);
  const day = addYears(firstDay, years);
  return {
    years,
    previousDay: addYears(firstDay, years - 1),
    day,
    restDays: diffDays(day, today),
  };
}

/** 前の記念日から次の記念日までの、進み具合の線 */
export function anniversaryProgressChart(
  { previousDay, day, restDays }: NextAnniversary,
  startLabel: string,
  endLabel: string,
): HighlightProgressChart {
  return {
    type: "progress",
    startLabel,
    currentLabel: "きょう",
    endLabel,
    progress: 1 - restDays / diffDays(day, previousDay),
  };
}
