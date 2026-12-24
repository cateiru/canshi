import type { FeedingRecord, FeedingRecordItem } from "@/db/schema";
import {
  dateTimeValues,
  type FormValues,
  toOptionalValue,
} from "@/features/external-access/presentation/operations/formValues";

type FeedingRecordItemValues = Pick<
  FeedingRecordItem,
  | "foodProductId"
  | "givenAmountG"
  | "leftoverAmountG"
  | "givenAmountLevel"
  | "leftoverLevel"
  | "baseAmount"
>;

/**
 * 保存済みの記録を、フォームの値にする。AI との接続・API・GraphQL の編集で、
 * 指定された項目だけを上書きするのに使う
 */
export function toFeedingRecordFormValues(
  record: FeedingRecord,
  items: readonly FeedingRecordItemValues[],
): FormValues {
  return {
    ...dateTimeValues("occurredDate", "occurredTime", record.occurredAt),
    mode: record.mode,
    givenAmountRate: record.givenAmountRate ?? undefined,
    leftoverRate: record.leftoverRate ?? undefined,
    memo: toOptionalValue(record.memo),
    items: items.map((item) => ({
      foodProductId: item.foodProductId,
      givenAmountG: item.givenAmountG ?? undefined,
      leftoverAmountG: item.leftoverAmountG ?? undefined,
      givenAmountLevel: item.givenAmountLevel ?? undefined,
      leftoverLevel: item.leftoverLevel ?? undefined,
      baseAmount: item.baseAmount ?? undefined,
    })),
  };
}
