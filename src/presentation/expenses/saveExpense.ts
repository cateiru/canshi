import {
  type ExpenseFormFieldErrors,
  type ExpenseFormInput,
  expenseFormSchema,
} from "@/domain/expenses/schema";
import type { GraphqlFormState } from "@/presentation/graphql/client/useGraphqlMutation";
import { toGraphqlEnum } from "@/presentation/graphql/enumValues";
import {
  submitGraphqlMediaForm,
  toMediaAssetIdsInput,
} from "@/presentation/media/graphqlMedia";
import type { MediaFormState } from "@/presentation/media/useMediaFormAction";
import type { CreateExpenseMutation } from "./expenses.generated";

export type ExpenseFormState = MediaFormState &
  Pick<GraphqlFormState<ExpenseFormFieldErrors>, "fieldErrors">;

/** フォームの値を確かめて保存する。写真は選んだときに送ってあるため、その ID だけを送る */
export async function saveExpense(
  formData: FormData,
  save: (
    input: ReturnType<typeof toExpenseInput>,
  ) => Promise<CreateExpenseMutation["createExpense"]>,
): Promise<ExpenseFormState> {
  const parsed = expenseFormSchema.safeParse({
    spentDate: formData.get("spentDate"),
    amountYen: formData.get("amountYen"),
    category: formData.get("category"),
    catIds: formData.getAll("catIds"),
    hospitalVisitIds: formData.getAll("hospitalVisitIds"),
    memo: formData.get("memo"),
  });
  if (!parsed.success) {
    return { fieldErrors: parsed.error.flatten().fieldErrors };
  }
  return submitGraphqlMediaForm(() =>
    save(toExpenseInput(parsed.data, toMediaAssetIdsInput(formData))),
  );
}

/** フォームの値を GraphQL の入力にする。空にした項目は、編集で消えるよう null にする */
function toExpenseInput(
  data: ExpenseFormInput,
  mediaAssetIds: string[] | undefined,
) {
  return {
    ...data,
    category: toGraphqlEnum(data.category),
    memo: data.memo ?? null,
    mediaAssetIds,
  };
}
