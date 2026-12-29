import {
  type FeedingPresetFormInput,
  feedingPresetScreenFormSchema,
} from "@/domain/feeding-presets/schema";
import { readFormItems } from "@/features/feeding-records/presentation/formItems";
import {
  type GraphqlFormState,
  submitGraphqlForm,
} from "@/features/graphql/presentation/client/useGraphqlMutation";
import { toGraphqlEnum } from "@/features/graphql/presentation/enumValues";
import { splitZodErrors } from "@/features/graphql/presentation/zodFieldErrors";

/** フォームの値を確かめて保存し、プリセットの一覧へ移る。商品の行のエラーは `items.0.givenAmountG` のような名前にする */
export async function saveFeedingPreset(
  formData: FormData,
  save: (input: ReturnType<typeof toFeedingPresetInput>) => Promise<unknown>,
): Promise<GraphqlFormState> {
  const parsed = feedingPresetScreenFormSchema.safeParse({
    name: formData.get("name"),
    mode: formData.get("mode"),
    givenAmountRate: formData.get("givenAmountRate"),
    leftoverRate: formData.get("leftoverRate"),
    items: readFormItems(formData, [
      "foodProductId",
      "givenAmountG",
      "givenAmountLevel",
      "baseAmount",
    ]),
  });
  if (!parsed.success) {
    return { fieldErrors: splitZodErrors(parsed.error).fieldErrors };
  }
  return submitGraphqlForm(
    () => save(toFeedingPresetInput(parsed.data)),
    "/feeding-presets",
  );
}

/** フォームの値を GraphQL の入力にする。使わない記録方法の項目は、確かめたときに除かれている */
function toFeedingPresetInput(data: FeedingPresetFormInput) {
  return data.mode === "strict"
    ? { ...data, mode: toGraphqlEnum(data.mode) }
    : {
        ...data,
        mode: toGraphqlEnum(data.mode),
        items: data.items.map((item) => ({
          ...item,
          givenAmountLevel: toGraphqlEnum(item.givenAmountLevel),
        })),
      };
}
