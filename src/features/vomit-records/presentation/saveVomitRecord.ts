import {
  type VomitRecordFormFieldErrors,
  type VomitRecordFormInput,
  vomitRecordFormSchema,
} from "@/domain/vomit-records/schema";
import type { GraphqlFormState } from "@/features/graphql/presentation/client/useGraphqlMutation";
import {
  submitGraphqlMediaForm,
  toMediaAssetIdsInput,
} from "@/features/media/presentation/graphqlMedia";
import type { MediaFormState } from "@/features/media/presentation/useMediaFormAction";
import type { CreateVomitRecordMutation } from "./vomitRecords.generated";

export type VomitRecordFormState = MediaFormState &
  Pick<GraphqlFormState<VomitRecordFormFieldErrors>, "fieldErrors">;

/** フォームの値を確かめて保存する。写真は選んだときに送ってあるため、その ID だけを送る */
export async function saveVomitRecord(
  formData: FormData,
  save: (
    input: ReturnType<typeof toVomitRecordInput>,
  ) => Promise<CreateVomitRecordMutation["createVomitRecord"]>,
): Promise<VomitRecordFormState> {
  const parsed = vomitRecordFormSchema.safeParse({
    occurredDate: formData.get("occurredDate"),
    occurredTime: formData.get("occurredTime"),
    amount: formData.get("amount"),
    color: formData.get("color"),
    hasBlood: formData.get("hasBlood"),
    hasForeignObject: formData.get("hasForeignObject"),
    appetiteNote: formData.get("appetiteNote"),
    energyNote: formData.get("energyNote"),
    memo: formData.get("memo"),
  });
  if (!parsed.success) {
    return { fieldErrors: parsed.error.flatten().fieldErrors };
  }
  return submitGraphqlMediaForm(() =>
    save(toVomitRecordInput(parsed.data, toMediaAssetIdsInput(formData))),
  );
}

/** フォームの値を GraphQL の入力にする。空にした項目は、編集で消えるよう null にする */
function toVomitRecordInput(
  data: VomitRecordFormInput,
  mediaAssetIds: string[] | undefined,
) {
  return {
    ...data,
    amount: data.amount ?? null,
    color: data.color ?? null,
    appetiteNote: data.appetiteNote ?? null,
    energyNote: data.energyNote ?? null,
    memo: data.memo ?? null,
    mediaAssetIds,
  };
}
