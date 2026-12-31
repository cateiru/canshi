import type { HighlightSources } from "@/domain/highlights/sources";
import {
  addDays,
  localDateKey,
  parseDateOnly,
} from "@/domain/notifications/rules/localDate";
import { combineDateTimeUtc } from "@/shared/datetime";

type MedicationFixture = {
  name?: string;
  /** ひもづく症状の ID。`symptomSources` の症状では、渡した順に `symptom-0`・`symptom-1` になる */
  symptomId?: string;
  dosesPerDay?: number;
  /** 服用を始めた日（YYYY-MM-DD） */
  start: string;
  /** 終了予定日（YYYY-MM-DD） */
  end?: string;
  /** 手で服薬歴に移した日（YYYY-MM-DD） */
  archived?: string;
  /** あげた日時（`YYYY-MM-DD HH:MM`） */
  given?: string[];
  /** 「投薬できなかった」と記録した日時（`YYYY-MM-DD HH:MM`） */
  failed?: string[];
};

/** テスト用の、服薬予定と投薬の記録。省略すると、終了予定日のない、1 日 2 回の「目薬」になる */
export function medicationSources(
  ...fixtures: MedicationFixture[]
): Pick<
  HighlightSources,
  "medications" | "medicationDoses" | "endedMedicationDays"
> {
  const idOf = (index: number) => `medication-${index}`;
  return {
    medications: fixtures.map(
      (
        {
          name = "目薬",
          symptomId = null,
          dosesPerDay = 2,
          start,
          end = null,
          archived,
        },
        index,
      ) => ({
        id: idOf(index),
        symptomId,
        name,
        dosesPerDay,
        startDate: start,
        endDate: end,
        archivedAt: archived ? combineDateTimeUtc(archived, "12:00") : null,
      }),
    ),
    medicationDoses: fixtures
      .flatMap(({ given = [], failed = [] }, index) => [
        ...given.map((at) => doseOf(idOf(index), at, true)),
        ...failed.map((at) => doseOf(idOf(index), at, false)),
      ])
      .sort((a, b) => a.occurredAt.getTime() - b.occurredAt.getTime()),
    endedMedicationDays: fixtures.flatMap(
      ({ start, end, given = [] }, index) => {
        const byDay = Map.groupBy(given.toSorted(), (at) => at.split(" ")[0]);
        return [...byDay]
          .filter(([date]) => end && start <= date && date <= end)
          .map(([date, ats]) => ({
            medicationId: idOf(index),
            date,
            count: ats.length,
            latestAt: doseOf(idOf(index), ats[ats.length - 1], true).occurredAt,
          }));
      },
    ),
  };
}

function doseOf(medicationId: string, at: string, wasAdministered: boolean) {
  const [day, time] = at.split(" ");
  return {
    medicationId,
    occurredAt: combineDateTimeUtc(day, time),
    wasAdministered,
  };
}

/** `from` から `to` まで（YYYY-MM-DD、両端の日を含む）、毎日 `times`（HH:MM）にあげた日時 */
export function everyDay(from: string, to: string, ...times: string[]) {
  const ats: string[] = [];
  for (
    let day = parseDateOnly(from);
    localDateKey(day) <= to;
    day = addDays(day, 1)
  ) {
    ats.push(...times.map((time) => `${localDateKey(day)} ${time}`));
  }
  return ats;
}
