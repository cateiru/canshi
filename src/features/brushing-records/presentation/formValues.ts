import type { BrushingRecord } from "@/db/schema";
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
export function toBrushingRecordFormValues(record: BrushingRecord): FormValues {
  return {
    ...dateTimeValues("performedDate", "performedTime", record.performedAt),
    durationMinutes: toOptionalValue(record.durationMinutes),
    shedAmount: toOptionalValue(record.shedAmount),
    hasMats: toCheckboxValue(record.hasMats),
    hasSkinIssue: toCheckboxValue(record.hasSkinIssue),
    memo: toOptionalValue(record.memo),
  };
}
