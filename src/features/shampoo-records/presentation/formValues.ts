import type { ShampooRecord } from "@/db/schema";
import {
  dateTimeValues,
  type FormValues,
  toOptionalValue,
} from "@/features/external-access/presentation/operations/formValues";

/**
 * 保存済みの記録を、フォームの値にする。AI との接続・API・GraphQL の編集で、
 * 指定された項目だけを上書きするのに使う
 */
export function toShampooRecordFormValues(record: ShampooRecord): FormValues {
  return {
    ...dateTimeValues("performedDate", "performedTime", record.performedAt),
    memo: toOptionalValue(record.memo),
  };
}
