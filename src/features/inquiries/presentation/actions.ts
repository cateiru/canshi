"use server";

import { revalidatePath } from "next/cache";
import { requireUser } from "@/features/auth/presentation/session";
import { RATE_LIMITED_MESSAGE } from "@/features/rate-limits/domain/rateLimitPolicy";
import { isRateLimited } from "@/features/rate-limits/infrastructure/rateLimiter";
import { addInquiryMessage } from "../application/mutations";
import { inquiryPath } from "../domain/inquiryNotification";
import {
  type InquiryMessageFormFieldErrors,
  inquiryMessageFormSchema,
} from "../domain/schema";

export type InquiryReplyFormState = {
  fieldErrors?: InquiryMessageFormFieldErrors;
  formError?: string;
  /** 送れた回数。フォームは増えたときに入力欄を空にする */
  sentCount?: number;
};

/**
 * お問い合わせの会話に、続きのメッセージを送る。送った後も同じページにとどまり、会話を表示し直す。
 * お問い合わせが本人のものかは、書き込みの文の中で確かめる
 */
export async function sendInquiryReplyAction(
  inquiryId: string,
  prevState: InquiryReplyFormState,
  formData: FormData,
): Promise<InquiryReplyFormState> {
  const user = await requireUser();
  const parsed = inquiryMessageFormSchema.safeParse({
    body: formData.get("body"),
  });
  if (!parsed.success) {
    return {
      fieldErrors: parsed.error.flatten().fieldErrors,
      sentCount: prevState.sentCount,
    };
  }
  // 運営が読み切れないほど送られないよう、ユーザーごとに数える
  if (await isRateLimited("inquiry-send", { userId: user.id })) {
    return {
      formError: `${RATE_LIMITED_MESSAGE}。`,
      sentCount: prevState.sentCount,
    };
  }

  const result = await addInquiryMessage(inquiryId, user.id, parsed.data.body);
  if (result === "not-found") {
    return {
      formError: "お問い合わせが見つかりませんでした",
      sentCount: prevState.sentCount,
    };
  }

  // 続きを送ると返信の通知を完了にするため、ヘッダーの通知のバッジを含めて表示し直す
  revalidatePath(inquiryPath(inquiryId));
  return { sentCount: (prevState.sentCount ?? 0) + 1 };
}
