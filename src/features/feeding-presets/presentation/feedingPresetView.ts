import { fromGraphqlEnum } from "@/features/graphql/presentation/enumValues";
import type { FeedingPresetFieldsFragment } from "./feedingPresets.generated";

export type FeedingPresetView = ReturnType<typeof toFeedingPresetView>;

/** GraphQL で読んだごはんのプリセットを、一覧・フォームが受け取る形にする */
export function toFeedingPresetView({
  mode,
  items,
  ...preset
}: FeedingPresetFieldsFragment) {
  return {
    ...preset,
    mode: fromGraphqlEnum(mode),
    items: items.map(
      ({ foodProduct, amountUnit, givenAmountLevel, ...item }, index) => ({
        ...item,
        // 明細は ID を持たず、同じ商品を 2 つ以上入れることもできるため、並び順で区別する
        key: String(index),
        amountUnit: fromGraphqlEnum(amountUnit),
        givenAmountLevel: givenAmountLevel && fromGraphqlEnum(givenAmountLevel),
        thumbnailUrl: foodProduct?.image?.thumbnailUrl,
      }),
    ),
  };
}
