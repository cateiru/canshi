import {
  type HospitalVisitFormFieldErrors,
  type HospitalVisitFormInput,
  hospitalVisitFormSchema,
} from "@/domain/hospital-visits/schema";
import type { GraphqlFormState } from "@/features/graphql/presentation/client/useGraphqlMutation";
import {
  submitGraphqlMediaForm,
  toMediaAssetIdsInput,
} from "@/features/media/presentation/graphqlMedia";
import type { MediaFormState } from "@/features/media/presentation/useMediaFormAction";
import type { CreateHospitalVisitMutation } from "./hospitalVisits.generated";

export type HospitalVisitFormState = MediaFormState &
  Pick<GraphqlFormState<HospitalVisitFormFieldErrors>, "fieldErrors">;

/**
 * フォームの値を確かめて保存する。写真は選んだときに送ってあるため、その ID だけを送る。
 * `linkExpenseRecordId`（病院代として紐付ける、もうある支出記録）は、追加するときだけ使う
 */
export async function saveHospitalVisit(
  formData: FormData,
  save: (
    input: ReturnType<typeof toHospitalVisitInput>,
    linkExpenseRecordId: string | undefined,
  ) => Promise<CreateHospitalVisitMutation["createHospitalVisit"]>,
): Promise<HospitalVisitFormState> {
  const parsed = hospitalVisitFormSchema.safeParse({
    symptomId: formData.get("symptomId"),
    visitedDate: formData.get("visitedDate"),
    visitedTime: formData.get("visitedTime"),
    reason: formData.get("reason"),
    expenseAmountYen: formData.get("expenseAmountYen"),
    linkExpenseRecordId: formData.get("linkExpenseRecordId"),
    diagnosis: formData.get("diagnosis"),
    examinationResults: formData.get("examinationResults"),
    treatment: formData.get("treatment"),
    nextVisitDate: formData.get("nextVisitDate"),
    nextVisitTime: formData.get("nextVisitTime"),
    memo: formData.get("memo"),
  });
  if (!parsed.success) {
    return { fieldErrors: parsed.error.flatten().fieldErrors };
  }
  const state = await submitGraphqlMediaForm(() =>
    save(
      toHospitalVisitInput(parsed.data, toMediaAssetIdsInput(formData)),
      parsed.data.linkExpenseRecordId,
    ),
  );
  // 紐付ける支出記録には入力欄がないため、フォーム全体のエラーとして出す
  const linkError = state.fieldErrors?.linkExpenseRecordId?.[0];
  return linkError ? { ...state, formError: linkError } : state;
}

/** フォームの値を GraphQL の入力にする。空にした項目は、編集で消えるよう null にする */
function toHospitalVisitInput(
  { linkExpenseRecordId, ...data }: HospitalVisitFormInput,
  mediaAssetIds: string[] | undefined,
) {
  return {
    ...data,
    symptomId: data.symptomId ?? null,
    diagnosis: data.diagnosis ?? null,
    examinationResults: data.examinationResults ?? null,
    treatment: data.treatment ?? null,
    // もうある支出記録と紐付けた後の再送信で、空の病院代を送ると、その支出記録が削除されてしまう
    expenseAmountYen:
      data.expenseAmountYen ?? (linkExpenseRecordId ? undefined : null),
    nextVisitDate: data.nextVisitDate ?? null,
    nextVisitTime: data.nextVisitTime ?? null,
    memo: data.memo ?? null,
    mediaAssetIds,
  };
}
