import type { WeightRecord } from "@/db/schema";
import {
  dateTimeValues,
  type FormValues,
  toOptionalValue,
} from "@/features/external-access/presentation/operations/formValues";

/**
 * 保存済みの記録を、フォームの値にする。AI との接続・API・GraphQL の編集で、
 * 指定された項目だけを上書きするのに使う
 */
export function toWeightRecordFormValues(record: WeightRecord): FormValues {
  return {
    ...dateTimeValues("occurredDate", "occurredTime", record.occurredAt),
    inputMethod: record.inputMethod,
    combinedWeightKg: toOptionalValue(record.combinedWeightKg),
    humanWeightKg: toOptionalValue(record.humanWeightKg),
    catWeightKg: toOptionalValue(record.catWeightKg),
    bcs: toOptionalValue(record.bcs),
    memo: toOptionalValue(record.memo),
  };
}
