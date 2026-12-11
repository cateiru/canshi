"use server";

import { revalidatePath } from "next/cache";
import { requireUser } from "@/features/auth/presentation/session";
import type { SubmitRedirect } from "@/features/navigation/types";
import { RATE_LIMITED_MESSAGE } from "@/features/rate-limits/domain/rateLimitPolicy";
import { isRateLimited } from "@/features/rate-limits/infrastructure/rateLimiter";
import {
  addInquiryMessage,
  closeInquiry,
  createInquiry,
} from "../application/mutations";
import { INQUIRY_CLOSED_STATUSES } from "../domain/inquiry";
import { INQUIRIES_PATH, inquiryPath } from "../domain/inquiryNotification";
import {
  AWAITING_INQUIRIES_LIMIT_MESSAGE,
  CLOSED_INQUIRY_MESSAGE,
  INQUIRY_STATUS_LABEL,
} from "../domain/labels";
import {
  type InquiryMessageFormFieldErrors,
  inquiryMessageFormSchema,
} from "../domain/schema";

export type CreateInquiryFormState = SubmitRedirect & {
  fieldErrors?: InquiryMessageFormFieldErrors;
  formError?: string;
};

/**
 * お問い合わせを送る。送ったら、そのお問い合わせの会話のページへ移る。
 * メールアドレスなどは入力させず、ログイン中のユーザーのお問い合わせとして保存する
 */
export async function createInquiryAction(
  _prevState: CreateInquiryFormState,
  formData: FormData,
): Promise<CreateInquiryFormState> {
  const user = await requireUser();
  const parsed = inquiryMessageFormSchema.safeParse({
    body: formData.get("body"),
  });
  if (!parsed.success) {
    return { fieldErrors: parsed.error.flatten().fieldErrors };
  }
  // 運営が読み切れないほど送られないよう、続きの送信と合わせてユーザーごとに数える
  if (await isRateLimited("inquiry-send", { userId: user.id })) {
    return { formError: `${RATE_LIMITED_MESSAGE}。` };
  }

  const result = await createInquiry(user.id, parsed.data.body);
  if (result.status === "limit-reached") {
    return { formError: AWAITING_INQUIRIES_LIMIT_MESSAGE };
  }

  revalidatePath(INQUIRIES_PATH);
  return { redirectTo: inquiryPath(result.inquiryId) };
}

export type InquiryReplyFormState = {
  fieldErrors?: InquiryMessageFormFieldErrors;
  formError?: string;
  /**
   * お問い合わせが解決済み・クローズで送れなかったとき true。ページを表示し直すとフォームがなくなるため、
   * フォームは理由をトーストで伝える
   */
  closed?: boolean;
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
  if (result === "closed") {
    // 開いている間に運営が終えた場合も、終えた状態を表示し直す
    revalidatePath(inquiryPath(inquiryId));
    revalidatePath(INQUIRIES_PATH);
    return {
      formError: CLOSED_INQUIRY_MESSAGE,
      closed: true,
      sentCount: prevState.sentCount,
    };
  }

  // 続きを送ると返信の通知を完了にするため、ヘッダーの通知のバッジを含めて表示し直す
  revalidatePath(inquiryPath(inquiryId));
  revalidatePath(INQUIRIES_PATH);
  return { sentCount: (prevState.sentCount ?? 0) + 1 };
}

export type CloseInquiryActionResult = { error?: string };

/**
 * お問い合わせを、お問い合わせたユーザーとして解決済み・クローズにする。終えた後は戻せない。
 * 同じ状態への送り直しは成功として扱い、運営が先に別の状態で終えていたら、そのことを伝える
 */
export async function closeInquiryAction(
  inquiryId: string,
  status: unknown,
): Promise<CloseInquiryActionResult> {
  const user = await requireUser();
  const closedStatus = INQUIRY_CLOSED_STATUSES.find(
    (candidate) => candidate === status,
  );
  if (!closedStatus) {
    return { error: "お問い合わせの状態が正しくありません" };
  }

  const result = await closeInquiry(inquiryId, user.id, closedStatus);
  if (result.status === "not-found") {
    return { error: "お問い合わせが見つかりませんでした" };
  }
  // 終えたことを会話のページ・一覧の状態に出し、返信の通知を完了にしたためヘッダーのバッジも表示し直す
  revalidatePath(inquiryPath(inquiryId));
  revalidatePath(INQUIRIES_PATH);
  if (result.status === "already-closed" && result.current !== closedStatus) {
    return {
      error: `このお問い合わせは、すでに${INQUIRY_STATUS_LABEL[result.current]}になっています`,
    };
  }
  return {};
}
