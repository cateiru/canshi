import { z } from "zod";

/**
 * お問い合わせの 1 つのメッセージの長さの上限。管理画面の返信（`packages/admin/src/models.ts` の
 * `INQUIRY_MESSAGE_MAX_LENGTH`）と揃える
 */
export const INQUIRY_MESSAGE_MAX_LENGTH = 2000;

/** お問い合わせの内容（最初のメッセージ）と、続きのメッセージの入力 */
export const inquiryMessageFormSchema = z.object({
  body: z
    .string({ error: "内容を入力してください" })
    .trim()
    .min(1, "内容を入力してください")
    .max(
      INQUIRY_MESSAGE_MAX_LENGTH,
      `内容は${INQUIRY_MESSAGE_MAX_LENGTH}文字以内で入力してください`,
    ),
});

export type InquiryMessageFormInput = z.infer<typeof inquiryMessageFormSchema>;

export type InquiryMessageFormFieldErrors = Partial<
  Record<keyof InquiryMessageFormInput, string[]>
>;
