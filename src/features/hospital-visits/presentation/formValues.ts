import type { HospitalVisit } from "@/db/schema";
import {
  dateTimeValues,
  type FormValues,
  toOptionalValue,
} from "@/features/external-access/presentation/operations/formValues";
import { splitDateTimeUtc } from "@/features/shared/datetime";

/**
 * 保存済みの記録を、フォームの値にする。AI との接続・API・GraphQL の編集で、指定された項目だけを
 * 上書きするのに使う。病院代（`expenseAmountYen`）は、空にすると支出の記録が削除されるため、今の金額を渡す
 */
export function toHospitalVisitFormValues(
  visit: HospitalVisit,
  expenseAmountYen: number | null,
): FormValues {
  const nextVisit = visit.nextVisitAt
    ? splitDateTimeUtc(visit.nextVisitAt)
    : null;
  return {
    ...dateTimeValues("visitedDate", "visitedTime", visit.visitedAt),
    reason: visit.reason,
    symptomId: toOptionalValue(visit.symptomId),
    diagnosis: toOptionalValue(visit.diagnosis),
    examinationResults: toOptionalValue(visit.examinationResults),
    treatment: toOptionalValue(visit.treatment),
    nextVisitDate: nextVisit?.date ?? "",
    nextVisitTime: nextVisit?.time ?? "",
    memo: toOptionalValue(visit.memo),
    expenseAmountYen: toOptionalValue(expenseAmountYen),
  };
}
