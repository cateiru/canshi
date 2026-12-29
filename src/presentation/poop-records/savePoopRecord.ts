import {
  type PoopRecordFormFieldErrors,
  type PoopRecordFormInput,
  poopRecordFormSchema,
} from "@/domain/poop-records/schema";
import type { GraphqlFormState } from "@/presentation/graphql/client/useGraphqlMutation";
import { toGraphqlEnum } from "@/presentation/graphql/enumValues";
import {
  submitGraphqlMediaForm,
  toMediaAssetIdsInput,
} from "@/presentation/media/graphqlMedia";
import type { MediaFormState } from "@/presentation/media/useMediaFormAction";
import type { CreatePoopRecordMutation } from "./poopRecords.generated";

export type PoopRecordFormState = MediaFormState &
  Pick<GraphqlFormState<PoopRecordFormFieldErrors>, "fieldErrors">;

/** フォームの値を確かめて保存する。写真は選んだときに送ってあるため、その ID だけを送る */
export async function savePoopRecord(
  formData: FormData,
  save: (
    input: ReturnType<typeof toPoopRecordInput>,
  ) => Promise<CreatePoopRecordMutation["createPoopRecord"]>,
): Promise<PoopRecordFormState> {
  const parsed = poopRecordFormSchema.safeParse({
    occurredDate: formData.get("occurredDate"),
    occurredTime: formData.get("occurredTime"),
    amount: formData.get("amount"),
    color: formData.get("color"),
    consistency: formData.get("consistency"),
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
    save(toPoopRecordInput(parsed.data, toMediaAssetIdsInput(formData))),
  );
}

/** フォームの値を GraphQL の入力にする。空にした項目は、編集で消えるよう null にする */
function toPoopRecordInput(
  data: PoopRecordFormInput,
  mediaAssetIds: string[] | undefined,
) {
  return {
    ...data,
    consistency: toGraphqlEnum(data.consistency),
    amount: data.amount ?? null,
    color: data.color ?? null,
    appetiteNote: data.appetiteNote ?? null,
    energyNote: data.energyNote ?? null,
    memo: data.memo ?? null,
    mediaAssetIds,
  };
}
