import {
  catalogRequestCompletedDedupeKey,
  catalogRequestCompletedMessage,
} from "../domain/catalogRequest";
import { createCatalogRequestRepository } from "../infrastructure/catalogRequestRepository";

/*
 * 共通のごはん商品のリクエスト（ユースケース）。新しいリクエストはお問い合わせで受け付けるため、
 * ここでは以前に画面から送られたリクエストを、AI との接続（MCP）と管理画面
 * （`packages/admin/src/db/catalogFoodProductRequests.ts`）から完了にする
 */

export type CompleteCatalogFoodProductRequestResult =
  | "completed"
  | "already-completed"
  | "not-found";

/**
 * リクエストを完了にし、リクエストしたユーザーへの通知を作る。
 * 管理画面（`packages/admin/src/db/catalogFoodProductRequests.ts`）の完了の処理と揃える。
 * Push は次のスケジュール実行（`src/workflows/notification.ts`）で送る
 */
export async function completeCatalogFoodProductRequest(
  requestId: string,
  d1?: D1Database,
): Promise<CompleteCatalogFoodProductRequestResult> {
  const repository = createCatalogRequestRepository(d1);
  const request = await repository.findById(requestId);
  if (!request) {
    return "not-found";
  }
  if (request.completedAt) {
    return "already-completed";
  }
  const completed = await repository.complete(requestId, {
    ...catalogRequestCompletedMessage(request),
    dedupeKey: catalogRequestCompletedDedupeKey(requestId),
  });
  return completed ? "completed" : "already-completed";
}
