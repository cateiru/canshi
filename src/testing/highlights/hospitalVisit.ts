import type { HighlightHospitalVisit } from "@/domain/highlights/sources";
import { combineDateTimeUtc } from "@/shared/datetime";

/** テスト用の、`date`（YYYY-MM-DD）の 10 時の通院の記録。予約・症状・病院代のない「定期検診」を、`values` で変える */
export const hospitalVisit = (
  date: string,
  values: Partial<HighlightHospitalVisit> = {},
): HighlightHospitalVisit => ({
  visitedAt: combineDateTimeUtc(date, "10:00"),
  reason: "定期検診",
  nextVisitAt: null,
  symptomType: null,
  expense: null,
  ...values,
});
