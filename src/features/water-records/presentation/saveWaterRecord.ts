import {
  type WaterRecordFormFieldErrors,
  type WaterRecordFormInput,
  waterRecordFormSchema,
} from "@/domain/water-records/schema";
import {
  type GraphqlFormState,
  submitGraphqlForm,
} from "@/features/graphql/presentation/client/useGraphqlMutation";
import { toGraphqlEnum } from "@/features/graphql/presentation/enumValues";

export type WaterRecordFormState = GraphqlFormState<WaterRecordFormFieldErrors>;

/**
 * フォームの値を確かめて保存し、一覧へ戻る。値はサーバーでも同じスキーマで確かめるが、
 * 数値でない値などは GraphQL の入力の型に合わず送れないため、先に確かめて項目ごとのエラーを出す
 */
export async function saveWaterRecord(
  catId: string,
  formData: FormData,
  save: (input: ReturnType<typeof toWaterRecordInput>) => Promise<unknown>,
): Promise<WaterRecordFormState> {
  const parsed = waterRecordFormSchema.safeParse({
    occurredDate: formData.get("occurredDate"),
    occurredTime: formData.get("occurredTime"),
    measurementMethod: formData.get("measurementMethod"),
    suppliedAmountMl: formData.get("suppliedAmountMl"),
    remainingAmountMl: formData.get("remainingAmountMl"),
    hasSpill: formData.get("hasSpill"),
    wasWaterChanged: formData.get("wasWaterChanged"),
    subjectiveAmount: formData.get("subjectiveAmount"),
    memo: formData.get("memo"),
  });
  if (!parsed.success) {
    return { fieldErrors: parsed.error.flatten().fieldErrors };
  }
  return submitGraphqlForm(
    () => save(toWaterRecordInput(parsed.data)),
    `/cats/${catId}/water-records`,
  );
}

/**
 * フォームの値を GraphQL の入力にする。編集の入力は「省略した項目は変えない」ため、
 * 空にした項目は省略せず null にする
 */
function toWaterRecordInput(data: WaterRecordFormInput) {
  return {
    ...data,
    measurementMethod: toGraphqlEnum(data.measurementMethod),
    remainingAmountMl: data.remainingAmountMl ?? null,
    subjectiveAmount: data.subjectiveAmount
      ? toGraphqlEnum(data.subjectiveAmount)
      : null,
    memo: data.memo ?? null,
  };
}
