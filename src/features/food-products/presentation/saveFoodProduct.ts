import {
  type FoodProductFormFieldErrors,
  type FoodProductFormInput,
  foodProductFormSchema,
} from "@/domain/food-products/schema";
import type { GraphqlFormState } from "@/features/graphql/presentation/client/useGraphqlMutation";
import { toGraphqlEnum } from "@/features/graphql/presentation/enumValues";
import {
  submitGraphqlMediaForm,
  toMediaAssetIdsInput,
} from "@/features/media/presentation/graphqlMedia";
import type { MediaFormState } from "@/features/media/presentation/useMediaFormAction";
import type { CreateFoodProductMutation } from "./foodProducts.generated";

export type FoodProductFormState = MediaFormState &
  Pick<
    GraphqlFormState<FoodProductFormFieldErrors & { householdId?: string[] }>,
    "fieldErrors"
  >;

/** フォームの値を確かめて保存する。画像は選んだときに送ってあるため、その ID だけを送る */
export async function saveFoodProduct(
  formData: FormData,
  save: (
    input: ReturnType<typeof toFoodProductInput>,
  ) => Promise<CreateFoodProductMutation["createFoodProduct"]>,
): Promise<FoodProductFormState> {
  const parsed = foodProductFormSchema.safeParse({
    name: formData.get("name"),
    manufacturer: formData.get("manufacturer"),
    amountUnit: formData.get("amountUnit"),
    kcalPer100g: formData.get("kcalPer100g"),
    packageAmountG: formData.get("packageAmountG"),
    packageUnit: formData.get("packageUnit"),
    nutritionType: formData.get("nutritionType"),
    textureType: formData.get("textureType"),
    lifeStages: formData.getAll("lifeStages"),
    targetBreed: formData.get("targetBreed"),
  });
  if (!parsed.success) {
    return { fieldErrors: parsed.error.flatten().fieldErrors };
  }
  return submitGraphqlMediaForm(async () => {
    const { foodProduct, mediaError } = await save(
      toFoodProductInput(parsed.data, toMediaAssetIdsInput(formData)),
    );
    return { record: foodProduct, mediaError };
  });
}

/** フォームの値を GraphQL の入力にする。空にした項目は、編集で消えるよう null にする */
function toFoodProductInput(
  {
    amountUnit,
    nutritionType,
    textureType,
    lifeStages,
    ...data
  }: FoodProductFormInput,
  imageIds: string[] | undefined,
) {
  return {
    ...data,
    amountUnit: toGraphqlEnum(amountUnit),
    nutritionType: toGraphqlEnum(nutritionType),
    textureType: toGraphqlEnum(textureType),
    lifeStages: lifeStages.map((stage) => toGraphqlEnum(stage)),
    // 画像は 1 枚だけ。外したときは null を送る
    imageId: imageIds && (imageIds[0] ?? null),
  };
}
