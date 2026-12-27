"use server";

import { revalidatePath } from "next/cache";
import { requireHouseholdAccess } from "@/features/auth/presentation/session";
import type { HouseholdMemberActionResult } from "@/features/households/presentation/HouseholdMemberActionButton";
import { RATE_LIMITED_MESSAGE } from "@/features/rate-limits/domain/rateLimitPolicy";
import { isRateLimited } from "@/features/rate-limits/infrastructure/rateLimiter";
import {
  deleteRecordExport,
  requestRecordExport,
} from "../application/mutations";
import {
  type RecordExportFormFieldErrors,
  recordExportFormSchema,
} from "../domain/schema";
import { RECORD_EXPORT_START_ERROR } from "./messages";
import { recordExportsPath } from "./paths";
import { startRecordExport } from "./startRecordExport";

export type RecordExportFormState = {
  fieldErrors?: RecordExportFormFieldErrors;
  formError?: string;
  /** 依頼を受け付けたときに、トーストで知らせるメッセージ */
  message?: string;
};

/**
 * 記録の出力を依頼し、バッチを起動する。依頼後も同じページにとどまり、処理中の表示にする
 * （ページが 1 秒ごとに状態を確かめ、完了したら一覧を表示し直す）
 */
export async function requestRecordExportAction(
  householdId: string,
  _prevState: RecordExportFormState,
  formData: FormData,
): Promise<RecordExportFormState> {
  const { user } = await requireHouseholdAccess(householdId);
  const parsed = recordExportFormSchema.safeParse({
    recordTypes: formData.getAll("recordTypes"),
    includeMedia: formData.get("includeMedia"),
  });
  if (!parsed.success) {
    return { fieldErrors: parsed.error.flatten().fieldErrors };
  }
  // 出力ごとに zip を作って R2 に置くため、短い時間に繰り返し依頼されないよう、ユーザーごとに数える
  if (await isRateLimited("record-export", { userId: user.id })) {
    return { formError: `${RATE_LIMITED_MESSAGE}。` };
  }

  const result = await requestRecordExport(householdId, user.id, parsed.data);
  if (!result.ok) {
    return { formError: result.error };
  }

  const started = await startRecordExport(result.recordExportId);
  revalidatePath(recordExportsPath(householdId));
  if (!started) {
    return { formError: RECORD_EXPORT_START_ERROR };
  }
  return {
    message: "出力を始めました。完了すると、下の一覧からダウンロードできます。",
  };
}

/** 出力を削除する。処理中の出力は削除できない */
export async function deleteRecordExportAction(
  householdId: string,
  recordExportId: string,
): Promise<HouseholdMemberActionResult> {
  const { user } = await requireHouseholdAccess(householdId);
  const result = await deleteRecordExport(householdId, user.id, recordExportId);
  return result.ok ? {} : { error: result.error };
}
