import type { MemoRecord } from "@/db/schema";
import {
  dateTimeValues,
  type FormValues,
  toCheckboxValue,
} from "@/features/external-access/presentation/operations/formValues";

/**
 * 保存済みのメモを、フォームの値にする。AI との接続・API・GraphQL の編集で、
 * 指定された項目だけを上書きするのに使う。日付を残さないメモには、日付・時刻を入れない。
 * ラベルは、指定のしかたが違うため、呼び出し側で足す
 */
export function toMemoRecordFormValues(record: MemoRecord): FormValues {
  return {
    hasDate: toCheckboxValue(record.recordedAt !== null),
    ...(record.recordedAt
      ? dateTimeValues("recordedDate", "recordedTime", record.recordedAt)
      : {}),
    content: record.content,
  };
}
