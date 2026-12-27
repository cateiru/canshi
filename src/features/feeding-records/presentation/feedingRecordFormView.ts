import { toFeedingPresetView } from "@/features/feeding-presets/presentation/feedingPresetView";
import {
  type FoodProductOption,
  toFoodProductOption,
} from "@/features/food-products/presentation/foodProductView";
import { fromGraphqlEnum } from "@/features/graphql/presentation/enumValues";
import type {
  FeedingRecordFormChoicesFragment,
  FeedingRecordFormValuesFragment,
} from "./feedingRecords.generated";

/** GraphQL で読んだ家の商品・プリセットを、フォームで選ぶ形にする */
export function toFeedingRecordFormChoices({
  foodProducts,
  feedingPresets,
}: FeedingRecordFormChoicesFragment) {
  return {
    foodProducts: foodProducts.map(toFoodProductOption),
    presets: feedingPresets.map(toFeedingPresetView),
  };
}

export type FeedingRecordFormInitialValues = ReturnType<
  typeof toFeedingRecordInitialValues
>;

/** GraphQL で読んだごはんの記録を、編集のフォームが受け取る形にする */
export function toFeedingRecordInitialValues({
  mode,
  items,
  ...record
}: FeedingRecordFormValuesFragment) {
  return {
    ...record,
    mode: fromGraphqlEnum(mode),
    items: items.map(
      ({ foodProduct, givenAmountLevel, leftoverLevel, ...item }) => ({
        ...item,
        givenAmountLevel: givenAmountLevel && fromGraphqlEnum(givenAmountLevel),
        leftoverLevel: leftoverLevel && fromGraphqlEnum(leftoverLevel),
      }),
    ),
  };
}

/**
 * 記録がもともと使っている、保管庫にある商品。編集のフォームの選択肢に足し、商品を保管庫へ移した後も、
 * 過去の記録の量や日時を直して保存できるようにする。ほかの家の商品は、選んでも保存できないため含まない
 */
export function archivedFoodProductsOf(
  { items }: FeedingRecordFormValuesFragment,
  householdId: string,
): FoodProductOption[] {
  const products = new Map<string, FoodProductOption>();
  for (const { foodProduct } of items) {
    if (foodProduct?.archivedAt && foodProduct.household.id === householdId) {
      const { household: _household, ...product } = foodProduct;
      products.set(product.id, toFoodProductOption(product));
    }
  }
  return [...products.values()];
}
