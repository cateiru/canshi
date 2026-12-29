import {
  type MedicationFormFieldErrors,
  type MedicationFormInput,
  medicationFormSchema,
} from "@/domain/medications/schema";
import type { GraphqlFormState } from "@/features/graphql/presentation/client/useGraphqlMutation";
import {
  submitGraphqlMediaForm,
  toMediaAssetIdsInput,
} from "@/features/media/presentation/graphqlMedia";
import type { MediaFormState } from "@/features/media/presentation/useMediaFormAction";
import type { CreateMedicationMutation } from "./medications.generated";

export type MedicationFormState = MediaFormState &
  Pick<GraphqlFormState<MedicationFormFieldErrors>, "fieldErrors">;

/** フォームの値を確かめて保存する。写真は選んだときに送ってあるため、その ID だけを送る */
export async function saveMedication(
  formData: FormData,
  save: (
    input: ReturnType<typeof toMedicationInput>,
  ) => Promise<CreateMedicationMutation["createMedication"]>,
): Promise<MedicationFormState> {
  const parsed = medicationFormSchema.safeParse({
    symptomId: formData.get("symptomId"),
    name: formData.get("name"),
    doseAmount: formData.get("doseAmount"),
    dosesPerDay: formData.get("dosesPerDay"),
    startDate: formData.get("startDate"),
    endDate: formData.get("endDate"),
    hospitalVisitId: formData.get("hospitalVisitId"),
  });
  if (!parsed.success) {
    return { fieldErrors: parsed.error.flatten().fieldErrors };
  }
  return submitGraphqlMediaForm(() =>
    save(toMedicationInput(parsed.data, toMediaAssetIdsInput(formData))),
  );
}

/** フォームの値を GraphQL の入力にする。空にした項目は、編集で消えるよう null にする */
function toMedicationInput(
  data: MedicationFormInput,
  mediaAssetIds: string[] | undefined,
) {
  return {
    ...data,
    symptomId: data.symptomId ?? null,
    endDate: data.endDate ?? null,
    hospitalVisitId: data.hospitalVisitId ?? null,
    mediaAssetIds,
  };
}
