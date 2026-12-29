import {
  type HouseholdNameFormFieldErrors,
  householdNameFormSchema,
} from "@/domain/households/schema";
import {
  type GraphqlFormState,
  toGraphqlFormErrors,
} from "@/features/graphql/presentation/client/useGraphqlMutation";

/** 家の名前のフォームの状態 */
export type HouseholdFormState = GraphqlFormState<HouseholdNameFormFieldErrors>;

/**
 * 家を作成したあとの遷移先。家の設定からはメンバーを招待できる家のページへ、
 * 猫一覧からは作成した家が並ぶ猫一覧へ戻す
 */
const CREATE_HOUSEHOLD_REDIRECT = {
  settings: (householdId: string) => `/settings/households/${householdId}`,
  cats: () => "/cats",
} as const;

export type CreateHouseholdDestination = keyof typeof CREATE_HOUSEHOLD_REDIRECT;

/** フォームの値を確かめて家を作成する。`create` は、作成した家の ID を返す */
export async function saveNewHousehold(
  destination: CreateHouseholdDestination,
  formData: FormData,
  create: (input: { name: string }) => Promise<string>,
): Promise<HouseholdFormState> {
  const parsed = parseHouseholdName(formData);
  if (!parsed.success) {
    return { fieldErrors: parsed.error.flatten().fieldErrors };
  }
  try {
    const householdId = await create(parsed.data);
    return { redirectTo: CREATE_HOUSEHOLD_REDIRECT[destination](householdId) };
  } catch (error) {
    return toGraphqlFormErrors(error);
  }
}

/** フォームの値を確かめて、家の名前を保存する。保存後も同じ画面にとどまる。保存できたら、エラーのない状態を返す */
export async function saveHouseholdName(
  formData: FormData,
  update: (input: { name: string }) => Promise<unknown>,
): Promise<HouseholdFormState> {
  const parsed = parseHouseholdName(formData);
  if (!parsed.success) {
    return { fieldErrors: parsed.error.flatten().fieldErrors };
  }
  try {
    await update(parsed.data);
    return {};
  } catch (error) {
    return toGraphqlFormErrors(error);
  }
}

function parseHouseholdName(formData: FormData) {
  return householdNameFormSchema.safeParse({ name: formData.get("name") });
}
