import {
  type MemoRecordFormFieldErrors,
  type MemoRecordFormInput,
  memoRecordFormSchema,
} from "@/domain/memo-records/schema";
import type { GraphqlFormState } from "@/features/graphql/presentation/client/useGraphqlMutation";
import {
  submitGraphqlMediaForm,
  toMediaAssetIdsInput,
} from "@/features/media/presentation/graphqlMedia";
import type { MediaFormState } from "@/features/media/presentation/useMediaFormAction";
import type { CreateMemoRecordMutation } from "./memoRecords.generated";

export type MemoRecordFormState = MediaFormState &
  Pick<GraphqlFormState<MemoRecordFormFieldErrors>, "fieldErrors">;

/** フォームの値を確かめて保存する。画像は選んだときに送ってあるため、その ID だけを送る */
export async function saveMemoRecord(
  formData: FormData,
  save: (
    input: ReturnType<typeof toMemoRecordInput>,
  ) => Promise<CreateMemoRecordMutation["createMemoRecord"]>,
): Promise<MemoRecordFormState> {
  const parsed = memoRecordFormSchema.safeParse({
    hasDate: formData.get("hasDate"),
    recordedDate: formData.get("recordedDate"),
    recordedTime: formData.get("recordedTime"),
    content: formData.get("content"),
    // TagInput が送るラベル（`MemoRecordForm` 参照）
    labels: formData
      .getAll("labels")
      .map((label): unknown => JSON.parse(String(label))),
  });
  if (!parsed.success) {
    return { fieldErrors: parsed.error.flatten().fieldErrors };
  }
  return submitGraphqlMediaForm(() =>
    save(toMemoRecordInput(parsed.data, toMediaAssetIdsInput(formData))),
  );
}

/** フォームの値を GraphQL の入力にする。日付を残さないメモは、編集で日付が消えるよう null にする */
function toMemoRecordInput(
  { recordedDate, recordedTime, content, labels }: MemoRecordFormInput,
  mediaAssetIds: string[] | undefined,
) {
  return { recordedDate, recordedTime, content, labels, mediaAssetIds };
}
