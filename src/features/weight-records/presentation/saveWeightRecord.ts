import {
  type WeightRecordFormFieldErrors,
  type WeightRecordFormInput,
  weightRecordFormSchema,
} from "@/domain/weight-records/schema";
import {
  type GraphqlFormState,
  submitGraphqlForm,
} from "@/features/graphql/presentation/client/useGraphqlMutation";
import { toGraphqlEnum } from "@/features/graphql/presentation/enumValues";

export type WeightRecordFormState =
  GraphqlFormState<WeightRecordFormFieldErrors>;

/** フォームの値を確かめて保存し、一覧へ戻る（`saveWaterRecord` と同じ形） */
export async function saveWeightRecord(
  catId: string,
  formData: FormData,
  save: (input: ReturnType<typeof toWeightRecordInput>) => Promise<unknown>,
): Promise<WeightRecordFormState> {
  const parsed = weightRecordFormSchema.safeParse({
    occurredDate: formData.get("occurredDate"),
    occurredTime: formData.get("occurredTime"),
    inputMethod: formData.get("inputMethod"),
    combinedWeightKg: formData.get("combinedWeightKg"),
    humanWeightKg: formData.get("humanWeightKg"),
    catWeightKg: formData.get("catWeightKg"),
    bcs: formData.get("bcs"),
    memo: formData.get("memo"),
  });
  if (!parsed.success) {
    return { fieldErrors: parsed.error.flatten().fieldErrors };
  }
  return submitGraphqlForm(
    () => save(toWeightRecordInput(parsed.data)),
    `/cats/${catId}/weight-records`,
  );
}

/** フォームの値を GraphQL の入力にする。空にした項目は、編集で消えるよう null にする */
function toWeightRecordInput(data: WeightRecordFormInput) {
  return {
    ...data,
    inputMethod: toGraphqlEnum(data.inputMethod),
    combinedWeightKg: data.combinedWeightKg ?? null,
    humanWeightKg: data.humanWeightKg ?? null,
    catWeightKg: data.catWeightKg ?? null,
    bcs: data.bcs ?? null,
    memo: data.memo ?? null,
  };
}
