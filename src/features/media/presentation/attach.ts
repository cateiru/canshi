import { requireUser } from "@/features/auth/presentation/session";
import { parseMediaAssetIds } from "../domain/formFields";
import type { MediaRecordType } from "../domain/recordTypes";
import { saveRecordMedia } from "./saveRecordMedia";

/**
 * Server Action から呼ぶ。フォームの添付を記録に反映し、失敗したらフォーム用のエラーメッセージを返す
 */
export async function syncRecordMediaFromForm(
  recordType: MediaRecordType,
  recordId: string,
  formData: FormData,
): Promise<string | undefined> {
  // 記録への認可は呼び出し元の Server Action と `syncRecordMedia` で行うため、ここではログイン中の
  // ユーザーを引くだけ
  const user = await requireUser();
  const error = await saveRecordMedia(
    recordType,
    recordId,
    parseMediaAssetIds(formData),
    user.id,
  );
  return error?.message;
}
