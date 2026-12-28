import type { Medication, MedicationDose } from "@/db/schema";
import {
  dateTimeValues,
  type FormValues,
  toCheckboxValue,
  toOptionalValue,
} from "@/features/external-access/presentation/operations/formValues";

/*
 * 保存済みの服薬予定・投薬実績を、フォームの値にする。AI との接続・API・GraphQL の編集で、
 * 指定された項目だけを上書きするのに使う
 */

export function toMedicationFormValues(medication: Medication): FormValues {
  return {
    symptomId: toOptionalValue(medication.symptomId),
    name: medication.name,
    doseAmount: medication.doseAmount,
    dosesPerDay: toOptionalValue(medication.dosesPerDay),
    startDate: medication.startDate,
    endDate: toOptionalValue(medication.endDate),
    hospitalVisitId: toOptionalValue(medication.hospitalVisitId),
  };
}

export function toMedicationDoseFormValues(dose: MedicationDose): FormValues {
  return {
    ...dateTimeValues("occurredDate", "occurredTime", dose.occurredAt),
    wasAdministered: toCheckboxValue(dose.wasAdministered),
    memo: toOptionalValue(dose.memo),
  };
}
