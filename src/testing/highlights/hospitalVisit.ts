import type { HighlightHospitalVisit } from "@/domain/highlights/sources";
import { combineDateTimeUtc } from "@/shared/datetime";

/** テスト用の、`date`（YYYY-MM-DD）の 10 時の通院の記録。症状も病院代もない「定期検診」を、`values` で変える */
export const hospitalVisit = (
  date: string,
  values: Partial<HighlightHospitalVisit> = {},
): HighlightHospitalVisit => ({
  visitedAt: combineDateTimeUtc(date, "10:00"),
  reason: "定期検診",
  symptomType: null,
  expense: null,
  ...values,
});
