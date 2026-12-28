import type { VomitRecord } from "@/db/schema";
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
export function toVomitRecordFormValues(record: VomitRecord): FormValues {
  return {
    ...dateTimeValues("occurredDate", "occurredTime", record.occurredAt),
    amount: toOptionalValue(record.amount),
    color: toOptionalValue(record.color),
    hasBlood: toCheckboxValue(record.hasBlood),
    hasForeignObject: toCheckboxValue(record.hasForeignObject),
    appetiteNote: toOptionalValue(record.appetiteNote),
    energyNote: toOptionalValue(record.energyNote),
    memo: toOptionalValue(record.memo),
  };
}
