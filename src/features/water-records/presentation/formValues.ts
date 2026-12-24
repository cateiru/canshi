import type { WaterRecord } from "@/db/schema";
import {
  dateTimeValues,
  type FormValues,
  toCheckboxValue,
  toOptionalValue,
} from "@/features/external-access/presentation/operations/formValues";

/**
 * 保存済みの記録を、フォームの値にする。AI との接続・API・GraphQL の編集で、
 * 指定された項目だけを上書きするのに使う
 */
export function toWaterRecordFormValues(record: WaterRecord): FormValues {
  return {
    ...dateTimeValues("occurredDate", "occurredTime", record.occurredAt),
    measurementMethod: record.measurementMethod,
    suppliedAmountMl: record.suppliedAmountMl,
    remainingAmountMl: toOptionalValue(record.remainingAmountMl),
    hasSpill: toCheckboxValue(record.hasSpill),
    wasWaterChanged: toCheckboxValue(record.wasWaterChanged),
    subjectiveAmount: toOptionalValue(record.subjectiveAmount),
    memo: toOptionalValue(record.memo),
  };
}
