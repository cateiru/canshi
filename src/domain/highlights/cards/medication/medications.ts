import { isMedicationInHistory } from "@/domain/medications/history";
import {
  type LocalDate,
  localDateKey,
  parseDateOnly,
} from "@/domain/notifications/rules/localDate";
import type { HighlightCountChart } from "../../charts";
import type { HighlightMedication } from "../../sources";

/** 服用中の薬 */
export type CurrentMedication = HighlightMedication & { startDay: LocalDate };

/** 四角を並べる数の上限。1 日の回数には上限がないため、これより多ければ文だけにする */
const MAX_SQUARES = 42;

/** 服用中の薬。これから始めるものと、服薬歴に入ったもの（手で移したものを含む）は除く */
export function listCurrentMedications(
  medications: readonly HighlightMedication[],
  today: LocalDate,
): CurrentMedication[] {
  const todayKey = localDateKey(today);
  return medications
    .filter(
      (medication) =>
        medication.startDate <= todayKey &&
        !isMedicationInHistory(medication, todayKey),
    )
    .map((medication) => ({
      ...medication,
      startDay: parseDateOnly(medication.startDate),
    }));
}

/** 「「目薬」」。いくつもあれば「「目薬」「整腸剤」」と並べる */
export function quoteNames(
  medications: readonly Pick<HighlightMedication, "name">[],
): string {
  return [...new Set(medications.map(({ name }) => `「${name}」`))].join("");
}

/** 投薬の回数の四角 */
export function doseCountChart(
  filledCount: number,
  outlinedCount: number,
  note: string,
): HighlightCountChart | null {
  return filledCount + outlinedCount > MAX_SQUARES
    ? null
    : { type: "count", filledCount, outlinedCount, note };
}
