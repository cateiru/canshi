import { after } from "next/server";
import { logError } from "@/features/shared/logError";
import { failRecordExport, runRecordExport } from "../application/mutations";
import {
  getRecordExportEnv,
  type RecordExportEnv,
} from "../infrastructure/storage";
import {
  type RecordExportWorkflowEnv,
  startRecordExportWorkflow,
} from "../infrastructure/workflow";

/**
 * 出力のバッチを起動する。Workflow をバインドしていない環境（`next dev`・Worker Previews）では、
 * 応答を返した後に同じ処理を実行する（Worker Previews では `waitUntil` の時間の上限があるため、
 * 大きな出力は終わらないことがある）。起動できなければ出力を失敗にして false を返す
 */
export async function startRecordExport(
  recordExportId: string,
  env?: RecordExportEnv & RecordExportWorkflowEnv,
): Promise<boolean> {
  try {
    if (await startRecordExportWorkflow(recordExportId, env)) {
      return true;
    }
  } catch (error) {
    logError("記録の出力のバッチを起動できませんでした", error, {
      recordExportId,
    });
    await failRecordExport(recordExportId, env);
    return false;
  }

  const exportEnv = getRecordExportEnv(env);
  after(async () => {
    try {
      await runRecordExport(recordExportId, exportEnv);
    } catch (error) {
      logError("記録の出力に失敗しました", error, { recordExportId });
      await failRecordExport(recordExportId, exportEnv);
    }
  });
  return true;
}
