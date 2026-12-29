import {
  type CleaningTargetFormFieldErrors,
  type CleaningTargetFormInput,
  cleaningTargetFormSchema,
} from "@/domain/cleaning/targetSchema";
import {
  type GraphqlFormState,
  submitGraphqlForm,
} from "@/features/graphql/presentation/client/useGraphqlMutation";
import { toGraphqlEnum } from "@/features/graphql/presentation/enumValues";

export type CleaningTargetFormState =
  GraphqlFormState<CleaningTargetFormFieldErrors>;

/** フォームの値を確かめて保存し、掃除対象の一覧へ戻る */
export async function saveCleaningTarget(
  catId: string,
  formData: FormData,
  save: (input: ReturnType<typeof toCleaningTargetInput>) => Promise<unknown>,
): Promise<CleaningTargetFormState> {
  const parsed = cleaningTargetFormSchema.safeParse({
    name: formData.get("name"),
    frequencyValue: formData.get("frequencyValue"),
    frequencyUnit: formData.get("frequencyUnit"),
    isActive: formData.get("isActive"),
    notifyTime: formData.get("notifyTime"),
  });
  if (!parsed.success) {
    return { fieldErrors: parsed.error.flatten().fieldErrors };
  }
  return submitGraphqlForm(
    () => save(toCleaningTargetInput(parsed.data)),
    `/cats/${catId}/cleaning`,
  );
}

/** フォーム・ひな形の値を GraphQL の入力にする */
export function toCleaningTargetInput(data: CleaningTargetFormInput) {
  return { ...data, frequencyUnit: toGraphqlEnum(data.frequencyUnit) };
}
