import {
  type MemoLabelFormFieldErrors,
  type MemoLabelFormInput,
  memoLabelFormSchema,
} from "@/domain/memo-records/labelSchema";
import type { MemoLabelView } from "@/domain/memo-records/memoLabel";
import { toGraphqlFormErrors } from "@/features/graphql/presentation/client/useGraphqlMutation";

/** ラベルを保存した結果。断られたときは、項目ごとのエラーかフォーム全体のエラー */
export type MemoLabelFormResult =
  | { label: MemoLabelView }
  | { fieldErrors?: MemoLabelFormFieldErrors; formError?: string };

/** ラベルの名前を確かめて保存する。モーダルの中から呼び、結果を戻り値で返す */
export async function saveMemoLabel(
  input: MemoLabelFormInput,
  save: (input: MemoLabelFormInput) => Promise<{ memoLabel: MemoLabelView }>,
): Promise<MemoLabelFormResult> {
  const parsed = memoLabelFormSchema.safeParse(input);
  if (!parsed.success) {
    return { fieldErrors: parsed.error.flatten().fieldErrors };
  }
  try {
    const { memoLabel } = await save(parsed.data);
    return { label: memoLabel };
  } catch (error) {
    return toGraphqlFormErrors(error);
  }
}
