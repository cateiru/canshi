import {
  type BrushingRecordFormFieldErrors,
  type BrushingRecordFormInput,
  brushingRecordFormSchema,
} from "@/domain/brushing-records/schema";
import {
  type GraphqlFormState,
  submitGraphqlForm,
} from "@/features/graphql/presentation/client/useGraphqlMutation";
import { toGraphqlEnum } from "@/features/graphql/presentation/enumValues";

export type BrushingRecordFormState =
  GraphqlFormState<BrushingRecordFormFieldErrors>;

/** フォームの値を確かめて保存し、一覧へ戻る（`saveWaterRecord` と同じ形） */
export async function saveBrushingRecord(
  catId: string,
  formData: FormData,
  save: (input: ReturnType<typeof toBrushingRecordInput>) => Promise<unknown>,
): Promise<BrushingRecordFormState> {
  const parsed = brushingRecordFormSchema.safeParse({
    performedDate: formData.get("performedDate"),
    performedTime: formData.get("performedTime"),
    durationMinutes: formData.get("durationMinutes"),
    shedAmount: formData.get("shedAmount"),
    hasMats: formData.get("hasMats"),
    hasSkinIssue: formData.get("hasSkinIssue"),
    memo: formData.get("memo"),
  });
  if (!parsed.success) {
    return { fieldErrors: parsed.error.flatten().fieldErrors };
  }
  return submitGraphqlForm(
    () => save(toBrushingRecordInput(parsed.data)),
    `/cats/${catId}/brushing-records`,
  );
}

/** フォームの値を GraphQL の入力にする。空にした項目は、編集で消えるよう null にする */
function toBrushingRecordInput(data: BrushingRecordFormInput) {
  return {
    ...data,
    durationMinutes: data.durationMinutes ?? null,
    shedAmount: data.shedAmount ? toGraphqlEnum(data.shedAmount) : null,
    memo: data.memo ?? null,
  };
}
