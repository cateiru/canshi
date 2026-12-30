import {
  cleaningFrequencyOf,
  nextDueAfter,
} from "@/domain/cleaning/cleaningFrequency";
import {
  diffDays,
  getNaiveLocalDateParts,
  type LocalDate,
  localDateToUtcMidnight,
} from "@/domain/notifications/rules/localDate";
import type { HighlightCleaningTarget } from "../../sources";

/** 予定日を過ぎても、まだ使っているとみなす日数。無効にせずに記録をやめた対象のことを、伝え続けない */
const IN_USE_OVERDUE_DAYS = 30;

type CleaningSchedule = Pick<
  HighlightCleaningTarget,
  "frequencyValue" | "frequencyUnit"
>;

/** `performedDay` に掃除したときの、次の予定日。掃除の画面・通知と同じ計算で求める */
export function dueDayAfter(
  schedule: CleaningSchedule,
  performedDay: LocalDate,
): LocalDate {
  return getNaiveLocalDateParts(
    nextDueAfter(
      cleaningFrequencyOf(schedule),
      localDateToUtcMidnight(performedDay),
    ),
  );
}

/**
 * `performedDay` に掃除した後の予定日まで、きょうからあと何日か。過ぎていれば負の数。
 * 過ぎてから長くたち、もう使っていないとみなす対象では null
 */
export function restDaysAfter(
  schedule: CleaningSchedule,
  performedDay: LocalDate,
  today: LocalDate,
): number | null {
  const restDays = diffDays(dueDayAfter(schedule, performedDay), today);
  return restDays >= -IN_USE_OVERDUE_DAYS ? restDays : null;
}
