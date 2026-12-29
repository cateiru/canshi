import {
  type FeedingRecordFormInput,
  feedingRecordScreenFormSchema,
} from "@/domain/feeding-records/schema";
import {
  type GraphqlFormState,
  submitGraphqlForm,
} from "@/features/graphql/presentation/client/useGraphqlMutation";
import { toGraphqlEnum } from "@/features/graphql/presentation/enumValues";
import { splitZodErrors } from "@/features/graphql/presentation/zodFieldErrors";
import { readFormItems } from "./formItems";

/** フォームの値を確かめて保存し、ごはんの記録の一覧へ移る。商品の行のエラーは `items.0.givenAmountG` のような名前にする */
export async function saveFeedingRecord(
  catId: string,
  formData: FormData,
  save: (input: ReturnType<typeof toFeedingRecordInput>) => Promise<unknown>,
): Promise<GraphqlFormState> {
  const parsed = feedingRecordScreenFormSchema.safeParse({
    occurredDate: formData.get("occurredDate"),
    occurredTime: formData.get("occurredTime"),
    mode: formData.get("mode"),
    givenAmountRate: formData.get("givenAmountRate"),
    leftoverRate: formData.get("leftoverRate"),
    memo: formData.get("memo"),
    // フォームは選んでいる記録方法の入力欄だけを送る。どちらの項目を使うかは、スキーマが mode で決める
    items: readFormItems(formData, [
      "foodProductId",
      "givenAmountG",
      "leftoverAmountG",
      "givenAmountLevel",
      "leftoverLevel",
      "baseAmount",
    ]),
  });
  if (!parsed.success) {
    return { fieldErrors: splitZodErrors(parsed.error).fieldErrors };
  }
  return submitGraphqlForm(
    () => save(toFeedingRecordInput(parsed.data)),
    `/cats/${catId}/feeding-records`,
  );
}

/** フォームの値を GraphQL の入力にする。編集で空にした備考は、省略せずに null で送る */
function toFeedingRecordInput(data: FeedingRecordFormInput) {
  const memo = data.memo ?? null;
  return data.mode === "strict"
    ? { ...data, memo, mode: toGraphqlEnum(data.mode) }
    : {
        ...data,
        memo,
        mode: toGraphqlEnum(data.mode),
        items: data.items.map((item) => ({
          ...item,
          givenAmountLevel: toGraphqlEnum(item.givenAmountLevel),
          leftoverLevel: toGraphqlEnum(item.leftoverLevel),
        })),
      };
}
