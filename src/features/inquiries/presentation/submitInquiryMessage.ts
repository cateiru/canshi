import {
  type InquiryMessageFormFieldErrors,
  inquiryMessageFormSchema,
} from "@/domain/inquiries/schema";
import {
  type GraphqlFormState,
  toGraphqlFormErrors,
} from "@/features/graphql/presentation/client/useGraphqlMutation";
import type { SubmitRedirect } from "@/features/navigation/types";

export type InquiryFormState = GraphqlFormState<InquiryMessageFormFieldErrors>;

/** 新しいお問い合わせ・続きのフォームの値を確かめて送る。`send` は、送った後に移る先があれば返す */
export async function submitInquiryMessage(
  formData: FormData,
  send: (input: { body: string }) => Promise<SubmitRedirect>,
): Promise<InquiryFormState> {
  const parsed = inquiryMessageFormSchema.safeParse({
    body: formData.get("body"),
  });
  if (!parsed.success) {
    return { fieldErrors: parsed.error.flatten().fieldErrors };
  }
  try {
    return await send(parsed.data);
  } catch (error) {
    return toGraphqlFormErrors(error);
  }
}
