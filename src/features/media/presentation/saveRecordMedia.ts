import { logError } from "@/features/shared/logError";
import { syncRecordMedia } from "../application/attach";
import type { MediaRecordType } from "../domain/recordTypes";
import type { MediaSaveError } from "../domain/saveError";
import type { MediaEnv } from "../infrastructure/storage";

/**
 * 記録を保存した後に、添付を `assetIds` の並びに揃える（`syncRecordMedia`）。画面（Server Action）と
 * GraphQL の両方から使う。記録はもう保存してあるため、失敗しても例外にせず、理由を返す
 */
export async function saveRecordMedia(
  recordType: MediaRecordType,
  recordId: string,
  assetIds: string[] | null,
  userId: string,
  env?: MediaEnv,
): Promise<MediaSaveError | null> {
  try {
    const { error } = await syncRecordMedia(
      recordType,
      recordId,
      assetIds,
      userId,
      env,
    );
    return error
      ? { ...error, message: `記録は保存しましたが、${error.message}` }
      : null;
  } catch (error) {
    logError("添付の保存に失敗しました", error);
    return {
      code: "failed",
      message:
        "記録は保存しましたが、添付を保存できませんでした。もう一度保存してください",
    };
  }
}
