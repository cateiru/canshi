import {
  addDays,
  compareLocalDate,
  diffDays,
  getNaiveLocalDateParts,
  type LocalDate,
  localDateKey,
} from "@/domain/notifications/rules/localDate";
import {
  daysInPeriod,
  distinctDays,
  isInPeriod,
  latestOf,
  markDays,
  type Period,
  recentPeriod,
} from "../../calculations";
import { countSquaresChart } from "../../countSquares";
import { defineHighlightSet, type HighlightCard } from "../../definition";
import { formatCount } from "../../labels";
import type { HighlightMedicationDose } from "../../sources";
import { dailyTimesContent } from "../../usualTimes";
import { type CurrentMedication, listCurrentMedications } from "./medications";

/** 「飲ませられなかった」を伝えるのに要る、7 日の回数 */
const MIN_FAILED_COUNT = 2;
/** 予定の回数と比べるのに要る、始めてからの日数 */
const MIN_COUNTED_DAYS = 3;

/** ふだんの時刻を決めるのに使う日数 */
const USUAL_TIME_DAYS = 14;
/** ふだんの時刻を決めるのに要る、記録の数 */
const MIN_TIMED_RECORDS = 10;
/** ふだんの時刻を決めるのに要る、記録のある日の数。薬が多いと、1〜2 日で 10 回になるため */
const MIN_TIMED_DAYS = 3;

type DoseInput = {
  /** 投薬の記録。飲み終えた薬のものも含む */
  doses: readonly HighlightMedicationDose[];
  /** 服用中の薬と、その投薬の記録。記録のない薬は含まない */
  current: readonly CurrentMedicationDoses[];
  /** きょうを含む 7 日。途中のきょうは、記録のある分だけを数える */
  week: Period;
};

type CurrentMedicationDoses = {
  medication: CurrentMedication;
  /** 古い順で、1 つ以上ある */
  doses: readonly HighlightMedicationDose[];
};

/** 「投薬できなかった」記録が続いている */
const failedDoses: HighlightCard<DoseInput> = {
  kind: "medicationFailed",
  group: "attention",
  recordTypes: ["medicationDose"],
  evaluate({ doses, week }) {
    const ats = doses
      .filter(
        ({ wasAdministered, occurredAt }) =>
          !wasAdministered && isInPeriod(occurredAt, week),
      )
      .map(({ occurredAt }) => occurredAt);
    if (ats.length < MIN_FAILED_COUNT) {
      return null;
    }
    return {
      recordedAt: latestOf(ats),
      hides: [{ kind: "medicationGivenCount" }],
      text: `「飲ませられなかった」が、この7日で${formatCount(ats.length, "回")}ありました。`,
      chart: { type: "weekday", days: markDays(week, ats), mark: "cross" },
    };
  },
};

/** 予定の回数のうち、何回あげられたか */
const givenCount: HighlightCard<DoseInput> = {
  kind: "medicationGivenCount",
  group: "habit",
  recordTypes: ["medicationDose"],
  evaluate({ current, week }) {
    const days = current.flatMap((medication) => countByDay(medication, week));
    const sum = (key: keyof DoseCounts) =>
      days.reduce((total, counts) => total + counts[key], 0);
    const counts = {
      given: sum("given"),
      failed: sum("failed"),
      missing: sum("missing"),
    };
    if (counts.given === 0) {
      return null;
    }
    const outlinedCount = counts.failed + counts.missing;
    const expected = formatCount(counts.given + outlinedCount, "回");
    return {
      recordedAt: latestOf(
        current.flatMap(({ doses }) =>
          doses
            .filter(({ wasAdministered }) => wasAdministered)
            .map(({ occurredAt }) => occurredAt),
        ),
      ),
      text:
        outlinedCount === 0
          ? `この7日は、${expected}すべてあげられました。`
          : `この7日は、${expected}のうち${formatCount(counts.given, "回")}あげられました。`,
      chart: countSquaresChart(
        counts.given,
        outlinedCount,
        describeCounts(counts),
      ),
    };
  },
};

/** ふだんあげている時刻 */
const usualTimes: HighlightCard<DoseInput> = {
  kind: "medicationUsualTimes",
  group: "habit",
  recordTypes: ["medicationDose"],
  evaluate({ current }, { today }) {
    const period = recentPeriod(addDays(today, -1), USUAL_TIME_DAYS);
    const ats = current
      .flatMap(({ doses }) => doses)
      .filter(
        ({ wasAdministered, occurredAt }) =>
          wasAdministered && isInPeriod(occurredAt, period),
      )
      .map(({ occurredAt }) => occurredAt);
    return distinctDays(ats).length < MIN_TIMED_DAYS
      ? null
      : dailyTimesContent(ats, MIN_TIMED_RECORDS, "あげています");
  },
};

/** 服薬のハイライトのうち、投薬の記録から決めるもの */
export const MEDICATION_DOSE_HIGHLIGHTS = defineHighlightSet<DoseInput>(
  ({ medications, medicationDoses }, { today }) => {
    if (medicationDoses.length === 0) {
      return null;
    }
    const dosesOf = Map.groupBy(
      medicationDoses,
      ({ medicationId }) => medicationId,
    );
    return {
      doses: medicationDoses,
      current: listCurrentMedications(medications, today).flatMap(
        (medication) => {
          const doses = dosesOf.get(medication.id);
          return doses ? [{ medication, doses }] : [];
        },
      ),
      week: recentPeriod(today, 7),
    };
  },
  [failedDoses, givenCount, usualTimes],
);

/** 予定の回数の内訳 */
type DoseCounts = {
  /** あげられた回数 */
  given: number;
  /** 「投薬できなかった」と記録した回数 */
  failed: number;
  /** 記録のない回数 */
  missing: number;
};

/**
 * 薬 1 つの予定の回数を、1 日ずつ分ける。始めてから 3 日たっていない薬と、毎日あげてはいない薬は、空にする。
 *
 * 途中から記録を付け始めた薬に「記録なし」が並ばないよう、始めた日と、記録を付け始めた日の、遅いほうから数える。
 * その日ときょうは 1 日分に足りないのがふつうなので、記録のある分だけを予定に数える
 */
function countByDay(
  { medication: { startDay, dosesPerDay }, doses }: CurrentMedicationDoses,
  { from, to: today }: Period,
): DoseCounts[] {
  const dosesOfDay = Map.groupBy(doses, ({ occurredAt }) =>
    localDateKey(getNaiveLocalDateParts(occurredAt)),
  );
  const recordsOf = (day: LocalDate) => dosesOfDay.get(localDateKey(day)) ?? [];
  const countedFrom = later(
    startDay,
    getNaiveLocalDateParts(doses[0].occurredAt),
  );
  if (diffDays(today, countedFrom) < MIN_COUNTED_DAYS) {
    return [];
  }
  const days = daysInPeriod({ from: later(from, countedFrom), to: today });
  // 月に 1 回や、1 日おきの薬も、1 日の回数でしか登録できない。あげない日を「記録なし」にしないよう、
  // きのうまでの半分より多くの日に記録がある薬だけを数える
  const pastDays = days.slice(0, -1);
  const recordedDays = pastDays.filter((day) => recordsOf(day).length > 0);
  if (recordedDays.length <= pastDays.length / 2) {
    return [];
  }
  return days.map((day) => {
    const records = recordsOf(day);
    const givenRecords = records.filter(
      ({ wasAdministered }) => wasAdministered,
    ).length;
    // 二重に記録した日が、ほかの日のあげ忘れを埋めないよう、1 日の回数で頭打ちにする
    const given = Math.min(givenRecords, dosesPerDay);
    const failed = Math.min(records.length - givenRecords, dosesPerDay - given);
    const isPartialDay = [countedFrom, today].some(
      (partialDay) => compareLocalDate(day, partialDay) === 0,
    );
    return {
      given,
      failed,
      missing: isPartialDay ? 0 : dosesPerDay - given - failed,
    };
  });
}

/** 「塗りはあげた 13回、枠は記録なし 1回」 */
function describeCounts({ given, failed, missing }: DoseCounts): string {
  const rest = [
    { name: "あげられなかった", count: failed },
    { name: "記録なし", count: missing },
  ]
    .filter(({ count }) => count > 0)
    .map(({ name, count }) => `${name} ${formatCount(count, "回")}`);
  const givenText = `あげた ${formatCount(given, "回")}`;
  return rest.length === 0
    ? givenText
    : `塗りは${givenText}、枠は${rest.join("と、")}`;
}

function later(a: LocalDate, b: LocalDate): LocalDate {
  return compareLocalDate(a, b) >= 0 ? a : b;
}
