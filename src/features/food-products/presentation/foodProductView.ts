import { fromGraphqlEnum } from "@/features/graphql/presentation/enumValues";
import { toMediaAssetViews } from "@/features/media/presentation/graphqlMedia";
import type {
  FoodProductFieldsFragment,
  FoodProductOptionFieldsFragment,
} from "./foodProducts.generated";

export type FoodProductView = ReturnType<typeof toFoodProductView>;

/** GraphQL で読んだごはん商品を、カード・フォームが受け取る形にする */
export function toFoodProductView({
  image,
  ...product
}: FoodProductFieldsFragment) {
  return {
    ...product,
    amountUnit: fromGraphqlEnum(product.amountUnit),
    nutritionType: fromGraphqlEnum(product.nutritionType),
    textureType: fromGraphqlEnum(product.textureType),
    lifeStages: product.lifeStages.map((stage) => fromGraphqlEnum(stage)),
    /** 商品画像。1 枚までで、なければ空 */
    images: toMediaAssetViews(image ? [image] : []),
  };
}

export type FoodProductOption = ReturnType<typeof toFoodProductOption>;

/** GraphQL で読んだごはん商品を、プリセット・記録のフォームで選ぶ形にする */
export function toFoodProductOption({
  image,
  archivedAt,
  ...product
}: FoodProductOptionFieldsFragment) {
  return {
    ...product,
    amountUnit: fromGraphqlEnum(product.amountUnit),
    isArchived: archivedAt != null,
    thumbnailUrl: image?.thumbnailUrl,
  };
}
