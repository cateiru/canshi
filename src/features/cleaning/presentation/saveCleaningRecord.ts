import {
  type CleaningRecordFormFieldErrors,
  type CleaningRecordFormInput,
  cleaningRecordFormSchema,
} from "@/domain/cleaning/recordSchema";
import {
  type GraphqlFormState,
  submitGraphqlForm,
} from "@/features/graphql/presentation/client/useGraphqlMutation";

export type CleaningRecordFormState =
  GraphqlFormState<CleaningRecordFormFieldErrors>;

/** 掃除対象の実施記録の一覧のパス */
export function cleaningRecordsPath(catId: string, targetId: string): string {
  return `/cats/${catId}/cleaning/targets/${targetId}/records`;
}

/** フォームの値を確かめて保存し、一覧（`redirectTo`）へ戻る */
export async function saveCleaningRecord(
  redirectTo: string,
  formData: FormData,
  save: (input: ReturnType<typeof toCleaningRecordInput>) => Promise<unknown>,
): Promise<CleaningRecordFormState> {
  const parsed = cleaningRecordFormSchema.safeParse({
    performedDate: formData.get("performedDate"),
    performedTime: formData.get("performedTime"),
    memo: formData.get("memo"),
  });
  if (!parsed.success) {
    return { fieldErrors: parsed.error.flatten().fieldErrors };
  }
  return submitGraphqlForm(
    () => save(toCleaningRecordInput(parsed.data)),
    redirectTo,
    // 画面を開いた後に、掃除対象が削除された・無効にされたとき
    { hiddenFields: ["cleaningTargetId"] },
  );
}

/** フォームの値を GraphQL の入力にする。空にした項目は、編集で消えるよう null にする */
function toCleaningRecordInput(data: CleaningRecordFormInput) {
  return { ...data, memo: data.memo ?? null };
}
