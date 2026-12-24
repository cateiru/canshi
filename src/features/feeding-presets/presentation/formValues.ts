import type { FeedingPreset, FeedingPresetItem } from "@/db/schema";
import type { FormValues } from "@/features/external-access/presentation/operations/formValues";

type FeedingPresetItemValues = Pick<
  FeedingPresetItem,
  "foodProductId" | "givenAmountG" | "givenAmountLevel" | "baseAmount"
>;

/**
 * 保存済みのプリセットを、フォームの値にする。AI との接続・API・GraphQL の編集で、
 * 指定された項目だけを上書きするのに使う
 */
export function toFeedingPresetFormValues(
  preset: FeedingPreset,
  items: readonly FeedingPresetItemValues[],
): FormValues {
  return {
    name: preset.name,
    mode: preset.mode,
    givenAmountRate: preset.givenAmountRate ?? undefined,
    leftoverRate: preset.leftoverRate ?? undefined,
    items: items.map((item) => ({
      foodProductId: item.foodProductId,
      givenAmountG: item.givenAmountG ?? undefined,
      givenAmountLevel: item.givenAmountLevel ?? undefined,
      baseAmount: item.baseAmount ?? undefined,
    })),
  };
}
