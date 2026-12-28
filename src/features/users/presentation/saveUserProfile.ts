import { readProfileImageId } from "@/features/cats/domain/profileImageForm";
import {
  type GraphqlFormState,
  toGraphqlFormErrors,
} from "@/features/graphql/presentation/client/useGraphqlMutation";
import {
  type UserProfileFormFieldErrors,
  userProfileFormSchema,
} from "../domain/schema";

export type UserProfileFormState =
  GraphqlFormState<UserProfileFormFieldErrors> & {
    /** 保存できずに戻したときに、入力欄へ戻す送信した名前 */
    submittedName?: string;
  };

/**
 * プロフィールのフォームの値を確かめて保存し、アカウント設定へ戻る。アイコンだけ保存できなければ、
 * その理由を出して画面に残る
 */
export async function saveUserProfile(
  formData: FormData,
  update: (input: {
    name: string;
    /** 省略したら変えず、null なら外す */
    iconImageId: string | null | undefined;
  }) => Promise<{ mediaError?: { message: string } | null }>,
): Promise<UserProfileFormState> {
  const name = formData.get("name");
  const submittedName = typeof name === "string" ? name : undefined;
  const parsed = userProfileFormSchema.safeParse({ name });
  if (!parsed.success) {
    return { fieldErrors: parsed.error.flatten().fieldErrors, submittedName };
  }
  try {
    const { mediaError } = await update({
      ...parsed.data,
      iconImageId: readProfileImageId(formData),
    });
    return mediaError
      ? { formError: mediaError.message, submittedName }
      : { redirectTo: "/settings/account" };
  } catch (error) {
    return { ...toGraphqlFormErrors(error), submittedName };
  }
}
