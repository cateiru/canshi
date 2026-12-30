import {
  compareLocalDate,
  diffDays,
  getNaiveLocalDateParts,
  type LocalDate,
  localDateKey,
  localDateToUtcMidnight,
  parseDateOnly,
} from "@/domain/notifications/rules/localDate";
import { daysInPeriod, latestOf } from "../../calculations";
import { countSquaresChart } from "../../countSquares";
import { defineHighlightSet, type HighlightCard } from "../../definition";
import { formatCount, formatMonthDay, quoteNames } from "../../labels";
import {
  ENDED_MEDICATION_DAYS,
  type EndedMedicationDay,
  type HighlightMedication,
} from "../../sources";
import { type CurrentMedication, listCurrentMedications } from "./medications";

/** 始めてからの区切りの日数。長い順 */
const STARTED_MILESTONE_DAYS = [100, 30, 7];
/** もうすぐ終わると伝える、終了予定日までの日数 */
const ENDING_SOON_DAYS = 3;
/** 最後まであげたと伝えるのに要る、服用の日数。1 日だけの薬を「1日間、最後まで」とは言わない */
const MIN_COMPLETED_DAYS = 2;

type PeriodInput = {
  /** 服用中の薬 */
  current: readonly CurrentMedication[];
  /** 最近終わり、最後まであげた薬 */
  completed: readonly CompletedMedication[];
};

type CompletedMedication = HighlightMedication & {
  endDate: string;
  /** 始めた日から終了予定日までの日数。両端の日を含む */
  dayCount: number;
  /** あげた回数 */
  givenCount: number;
  latestAt: Date;
};

/** 終了予定日のない薬を始めてから、区切りの日数がたった */
const started: HighlightCard<PeriodInput> = {
  kind: "medicationStarted",
  group: "habit",
  recordTypes: ["medicationDose"],
  evaluate({ current }, { today }) {
    const openEnded = Map.groupBy(
      current.filter(({ endDate }) => endDate === null),
      ({ startDay }) => diffDays(today, startDay),
    );
    // 日数が違ってしまうため、その日だけ伝える
    const days = STARTED_MILESTONE_DAYS.find((days) => openEnded.has(days));
    const medications = days && openEnded.get(days);
    if (!medications) {
      return null;
    }
    return {
      recordedAt: localDateToUtcMidnight(medications[0].startDay),
      text: `${quoteNames(medications)}を始めて、${formatCount(days, "日")}たちました。`,
      chart: null,
    };
  },
};

/** もうすぐ終了予定日になる */
const endingSoon: HighlightCard<PeriodInput> = {
  kind: "medicationEndingSoon",
  group: "milestone",
  recordTypes: ["medicationDose"],
  evaluate({ current }, { today }) {
    const endDates = current.flatMap(({ endDate }) => endDate ?? []).toSorted();
    if (endDates.length === 0) {
      return null;
    }
    const endDay = parseDateOnly(endDates[0]);
    const restDays = diffDays(endDay, today);
    if (restDays > ENDING_SOON_DAYS) {
      return null;
    }
    const medications = current.filter(
      ({ endDate }) => endDate === endDates[0],
    );
    const { startDay } = medications[0];
    const totalDays = diffDays(endDay, startDay);
    const isSameStart = medications.every(
      (medication) => compareLocalDate(medication.startDay, startDay) === 0,
    );
    return {
      recordedAt: latestOf(
        medications.map(({ startDay }) => localDateToUtcMidnight(startDay)),
      ),
      text: `${quoteNames(medications)}は、${restDays === 0 ? "きょう" : `あと${formatCount(restDays, "日")}`}で終わります。`,
      // 始めた日が違うと、線の始まりにする日が 1 つに決まらない。1 日だけの薬は、線にする長さがない
      chart:
        isSameStart && totalDays > 0
          ? {
              type: "progress",
              startLabel: formatMonthDay(startDay),
              currentLabel: "きょう",
              endLabel: formatMonthDay(endDay),
              progress: diffDays(today, startDay) / totalDays,
            }
          : null,
    };
  },
};

/** 終了予定日まで、最後まであげた */
const completed: HighlightCard<PeriodInput> = {
  kind: "medicationCompleted",
  group: "milestone",
  recordTypes: ["medicationDose"],
  evaluate({ completed }) {
    if (completed.length === 0) {
      return null;
    }
    // いくつもあれば、最後に終わったもの、長くあげたものの順に選び、同じ期間の薬は一緒に伝える
    const [top] = completed.toSorted(
      (a, b) =>
        b.endDate.localeCompare(a.endDate) ||
        a.startDate.localeCompare(b.startDate),
    );
    const medications = completed.filter(
      ({ startDate, endDate }) =>
        startDate === top.startDate && endDate === top.endDate,
    );
    const givenCount = medications.reduce(
      (total, medication) => total + medication.givenCount,
      0,
    );
    return {
      recordedAt: latestOf(medications.map(({ latestAt }) => latestAt)),
      text: `${quoteNames(medications)}を${formatCount(top.dayCount, "日間")}、最後まであげました。`,
      chart: countSquaresChart(
        givenCount,
        0,
        `あげた ${formatCount(givenCount, "回")}`,
      ),
    };
  },
};

/** 服薬のハイライトのうち、服用を始めた日と終了予定日から決めるもの */
export const MEDICATION_PERIOD_HIGHLIGHTS = defineHighlightSet<PeriodInput>(
  ({ medications, endedMedicationDays }, { today }) => {
    const daysOf = Map.groupBy(
      endedMedicationDays,
      ({ medicationId }) => medicationId,
    );
    return {
      current: listCurrentMedications(medications, today),
      completed: medications.flatMap(
        (medication) =>
          toCompleted(medication, daysOf.get(medication.id) ?? [], today) ?? [],
      ),
    };
  },
  [started, endingSoon, completed],
);

/** 終了予定日を過ぎてから 7 日以内で、最後まであげた薬なら、その日数と回数。ほかは null */
function toCompleted(
  medication: HighlightMedication,
  days: readonly EndedMedicationDay[],
  today: LocalDate,
): CompletedMedication | null {
  const { startDate, endDate, archivedAt, dosesPerDay } = medication;
  if (endDate === null) {
    return null;
  }
  const endDay = parseDateOnly(endDate);
  const elapsedDays = diffDays(today, endDay);
  // 終了予定日より前に手で服薬歴に移した薬は、途中でやめている
  const isStopped =
    archivedAt !== null &&
    compareLocalDate(getNaiveLocalDateParts(archivedAt), endDay) < 0;
  if (elapsedDays < 1 || elapsedDays > ENDED_MEDICATION_DAYS || isStopped) {
    return null;
  }
  const countOf = new Map(days.map(({ date, count }) => [date, count]));
  const counts = daysInPeriod({
    from: parseDateOnly(startDate),
    to: endDay,
  }).map((day) => countOf.get(localDateKey(day)) ?? 0);
  return counts.length >= MIN_COMPLETED_DAYS && isCompleted(counts, dosesPerDay)
    ? {
        ...medication,
        endDate,
        dayCount: counts.length,
        givenCount: counts.reduce((total, count) => total + count),
        latestAt: latestOf(days.map(({ latestAt }) => latestAt)),
      }
    : null;
}

/**
 * 日ごとのあげた回数（`counts`）が、1 日も欠けずに予定の回数に届いているか。
 *
 * 夜から始めた薬は、始めた日が 1 日分に足りない。終わりの日の朝までに飲み終えることも多いため、そのときだけは、
 * 始めた日と終わりの日を合わせて 1 日分あればよい
 */
function isCompleted(counts: readonly number[], dosesPerDay: number): boolean {
  const first = counts[0];
  const last = counts[counts.length - 1];
  const isFull = (count: number) => count >= dosesPerDay;
  return (
    first > 0 &&
    last > 0 &&
    counts.slice(1, -1).every(isFull) &&
    (isFull(last) || (!isFull(first) && isFull(first + last)))
  );
}
