import { isMedicationInHistory } from "@/domain/medications/history";
import {
  type LocalDate,
  localDateKey,
  parseDateOnly,
} from "@/domain/notifications/rules/localDate";
import type { HighlightMedication } from "../../sources";

/** 服用中の薬 */
export type CurrentMedication = HighlightMedication & { startDay: LocalDate };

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
