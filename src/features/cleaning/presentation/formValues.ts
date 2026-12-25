import type { CleaningRecord, CleaningTarget } from "@/db/schema";
import {
  dateTimeValues,
  type FormValues,
  toCheckboxValue,
  toOptionalValue,
} from "@/features/external-access/presentation/operations/formValues";

/*
 * 保存済みのものを、フォームの値にする。AI との接続・API・GraphQL の編集で、
 * 指定された項目だけを上書きするのに使う
 */

export function toCleaningRecordFormValues(record: CleaningRecord): FormValues {
  return {
    ...dateTimeValues("performedDate", "performedTime", record.performedAt),
    memo: toOptionalValue(record.memo),
  };
}

export function toCleaningTargetFormValues(target: CleaningTarget): FormValues {
  return {
    name: target.name,
    frequencyValue: target.frequencyValue,
    frequencyUnit: target.frequencyUnit,
    isActive: toCheckboxValue(target.isActive),
    notifyTime: toOptionalValue(target.notifyTime),
  };
}
