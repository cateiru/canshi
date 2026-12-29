import {
  type RecordExportFormFieldErrors,
  recordExportFormSchema,
} from "@/domain/record-exports/schema";
import {
  type GraphqlFormState,
  toGraphqlFormErrors,
} from "@/features/graphql/presentation/client/useGraphqlMutation";
import { toGraphqlNameEnum } from "@/features/graphql/presentation/enumValues";
import type { RecordExportType } from "./recordExports.generated";

export type RecordExportFormState = Pick<
  GraphqlFormState<RecordExportFormFieldErrors>,
  "fieldErrors" | "formError"
> & {
  /** 依頼を受け付けたときに、トーストで知らせるメッセージ */
  message?: string;
};

/** フォームの値を確かめて、記録の出力を依頼する */
export async function submitRecordExport(
  formData: FormData,
  request: (input: {
    recordTypes: RecordExportType[];
    includeMedia: boolean;
  }) => Promise<unknown>,
): Promise<RecordExportFormState> {
  const parsed = recordExportFormSchema.safeParse({
    recordTypes: formData.getAll("recordTypes"),
    includeMedia: formData.get("includeMedia"),
  });
  if (!parsed.success) {
    return { fieldErrors: parsed.error.flatten().fieldErrors };
  }
  const { recordTypes, includeMedia } = parsed.data;
  try {
    await request({
      recordTypes: recordTypes.map(toGraphqlNameEnum),
      includeMedia,
    });
  } catch (error) {
    return toGraphqlFormErrors(error);
  }
  return {
    message: "出力を始めました。完了すると、下の一覧からダウンロードできます。",
  };
}
