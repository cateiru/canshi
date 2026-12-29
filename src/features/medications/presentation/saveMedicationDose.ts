import {
  type MedicationDoseFormFieldErrors,
  type MedicationDoseFormInput,
  medicationDoseFormSchema,
} from "@/domain/medications/doseSchema";
import {
  type GraphqlFormState,
  submitGraphqlForm,
} from "@/features/graphql/presentation/client/useGraphqlMutation";

export type MedicationDoseFormState =
  GraphqlFormState<MedicationDoseFormFieldErrors>;

/** 投薬実績の一覧のパス */
export function medicationDosesPath(
  catId: string,
  medicationId: string,
): string {
  return `/cats/${catId}/medications/${medicationId}/doses`;
}

/** フォームの値を確かめて保存し、一覧（`redirectTo`）へ戻る */
export async function saveMedicationDose(
  redirectTo: string,
  formData: FormData,
  save: (input: ReturnType<typeof toMedicationDoseInput>) => Promise<unknown>,
): Promise<MedicationDoseFormState> {
  const parsed = medicationDoseFormSchema.safeParse({
    occurredDate: formData.get("occurredDate"),
    occurredTime: formData.get("occurredTime"),
    wasAdministered: formData.get("wasAdministered"),
    memo: formData.get("memo"),
  });
  if (!parsed.success) {
    return { fieldErrors: parsed.error.flatten().fieldErrors };
  }
  return submitGraphqlForm(
    () => save(toMedicationDoseInput(parsed.data)),
    redirectTo,
    // 画面を開いた後に、服薬予定が削除されたとき
    { hiddenFields: ["medicationId"] },
  );
}

/** フォームの値を GraphQL の入力にする。空にした項目は、編集で消えるよう null にする */
function toMedicationDoseInput(data: MedicationDoseFormInput) {
  return {
    ...data,
    memo: data.memo ?? null,
  };
}
