import type { Symptom } from "@/db/schema";
import {
  dateTimeValues,
  type FormValues,
  toOptionalValue,
} from "@/features/external-access/presentation/operations/formValues";

/**
 * 保存済みの記録を、フォームの値にする。AI との接続・API・GraphQL の編集で、
 * 指定された項目だけを上書きするのに使う
 */
export function toSymptomFormValues(symptom: Symptom): FormValues {
  return {
    symptomType: symptom.symptomType,
    ...dateTimeValues("onsetDate", "onsetTime", symptom.onsetAt),
    frequencyOrSeverity: toOptionalValue(symptom.frequencyOrSeverity),
    appetiteNote: toOptionalValue(symptom.appetiteNote),
    energyNote: toOptionalValue(symptom.energyNote),
    status: symptom.status,
    hospitalVisitId: toOptionalValue(symptom.hospitalVisitId),
    memo: toOptionalValue(symptom.memo),
  };
}
