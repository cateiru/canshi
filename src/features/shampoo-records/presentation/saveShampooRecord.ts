import {
  type ShampooRecordFormFieldErrors,
  type ShampooRecordFormInput,
  shampooRecordFormSchema,
} from "@/domain/shampoo-records/schema";
import {
  type GraphqlFormState,
  submitGraphqlForm,
} from "@/features/graphql/presentation/client/useGraphqlMutation";

export type ShampooRecordFormState =
  GraphqlFormState<ShampooRecordFormFieldErrors>;

/** フォームの値を確かめて保存し、一覧へ戻る（`saveWaterRecord` と同じ形） */
export async function saveShampooRecord(
  catId: string,
  formData: FormData,
  save: (input: ReturnType<typeof toShampooRecordInput>) => Promise<unknown>,
): Promise<ShampooRecordFormState> {
  const parsed = shampooRecordFormSchema.safeParse({
    performedDate: formData.get("performedDate"),
    performedTime: formData.get("performedTime"),
    memo: formData.get("memo"),
  });
  if (!parsed.success) {
    return { fieldErrors: parsed.error.flatten().fieldErrors };
  }
  return submitGraphqlForm(
    () => save(toShampooRecordInput(parsed.data)),
    `/cats/${catId}/shampoo-records`,
  );
}

/** フォームの値を GraphQL の入力にする。空にした項目は、編集で消えるよう null にする */
function toShampooRecordInput(data: ShampooRecordFormInput) {
  return {
    ...data,
    memo: data.memo ?? null,
  };
}
