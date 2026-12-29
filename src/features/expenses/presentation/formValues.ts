import type { ExpenseRecord } from "@/db/schema";
import type { ExpenseLinks } from "@/domain/expenses/expenseRecord";
import {
  type FormValues,
  toOptionalValue,
} from "@/features/external-access/presentation/operations/formValues";
import { splitDateTimeUtc } from "@/features/shared/datetime";

/**
 * 保存済みの記録を、フォームの値にする。AI との接続・API・GraphQL の編集で、指定された項目だけを
 * 上書きするのに使う
 */
export function toExpenseFormValues(
  record: ExpenseRecord,
  { catIds, hospitalVisitIds }: ExpenseLinks,
): FormValues {
  return {
    spentDate: splitDateTimeUtc(record.spentAt).date,
    amountYen: record.amountYen,
    category: record.category,
    memo: toOptionalValue(record.memo),
    catIds,
    hospitalVisitIds,
  };
}
