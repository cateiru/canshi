import {
  type SymptomFormFieldErrors,
  type SymptomFormInput,
  symptomFormSchema,
} from "@/domain/symptoms/schema";
import type { GraphqlFormState } from "@/features/graphql/presentation/client/useGraphqlMutation";
import { toGraphqlEnum } from "@/features/graphql/presentation/enumValues";
import {
  submitGraphqlMediaForm,
  toMediaAssetIdsInput,
} from "@/features/media/presentation/graphqlMedia";
import type { MediaFormState } from "@/features/media/presentation/useMediaFormAction";
import type { CreateSymptomMutation } from "./symptoms.generated";

export type SymptomFormState = MediaFormState &
  Pick<GraphqlFormState<SymptomFormFieldErrors>, "fieldErrors">;

/** フォームの値を確かめて保存する。写真は選んだときに送ってあるため、その ID だけを送る */
export async function saveSymptom(
  formData: FormData,
  save: (
    input: ReturnType<typeof toSymptomInput>,
  ) => Promise<CreateSymptomMutation["createSymptom"]>,
): Promise<SymptomFormState> {
  const parsed = symptomFormSchema.safeParse({
    symptomType: formData.get("symptomType"),
    onsetDate: formData.get("onsetDate"),
    onsetTime: formData.get("onsetTime"),
    frequencyOrSeverity: formData.get("frequencyOrSeverity"),
    appetiteNote: formData.get("appetiteNote"),
    energyNote: formData.get("energyNote"),
    status: formData.get("status"),
    hospitalVisitId: formData.get("hospitalVisitId"),
    memo: formData.get("memo"),
  });
  if (!parsed.success) {
    return { fieldErrors: parsed.error.flatten().fieldErrors };
  }
  return submitGraphqlMediaForm(() =>
    save(toSymptomInput(parsed.data, toMediaAssetIdsInput(formData))),
  );
}

/** フォームの値を GraphQL の入力にする。空にした項目は、編集で消えるよう null にする */
function toSymptomInput(
  data: SymptomFormInput,
  mediaAssetIds: string[] | undefined,
) {
  return {
    ...data,
    status: toGraphqlEnum(data.status),
    frequencyOrSeverity: data.frequencyOrSeverity ?? null,
    appetiteNote: data.appetiteNote ?? null,
    energyNote: data.energyNote ?? null,
    hospitalVisitId: data.hospitalVisitId ?? null,
    memo: data.memo ?? null,
    mediaAssetIds,
  };
}
