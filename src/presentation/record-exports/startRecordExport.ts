import {
  failRecordExport,
  runRecordExport,
} from "@/application/record-exports/mutations";
import type { Defer } from "@/features/shared/defer";
import { logError } from "@/features/shared/logError";
import type { RecordExportEnv } from "@/infrastructure/record-exports/storage";
import {
  type RecordExportWorkflowEnv,
  startRecordExportWorkflow,
} from "@/infrastructure/record-exports/workflow";

/**
 * 出力のバッチを起動する。Workflow をバインドしていない環境（開発サーバー・Worker Previews）では、
 * 応答を返した後に同じ処理を実行する（Worker Previews では `waitUntil` の時間の上限があるため、
 * 大きな出力は終わらないことがある）。起動できなければ出力を失敗にして false を返す
 */
export async function startRecordExport(
  recordExportId: string,
  env: RecordExportEnv & RecordExportWorkflowEnv,
  defer: Defer,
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

  defer(async () => {
    try {
      await runRecordExport(recordExportId, env);
    } catch (error) {
      logError("記録の出力に失敗しました", error, { recordExportId });
      await failRecordExport(recordExportId, env);
    }
  });
  return true;
}
