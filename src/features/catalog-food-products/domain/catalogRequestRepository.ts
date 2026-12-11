import type { CatalogFoodProductRequest } from "./catalogRequest";

/** リクエストを完了にしたときに、リクエストしたユーザーへ送る通知 */
export type CatalogRequestCompletedNotification = {
  title: string;
  body: string;
  url: string;
  /** 通知の重複を防ぐキー */
  dedupeKey: string;
};

/**
 * 共通のごはん商品のリクエストの保存先。実装は `../infrastructure/catalogRequestRepository.ts`
 */
export interface CatalogRequestRepository {
  /** リクエストを読む。見つからなければ null */
  findById(id: string): Promise<CatalogFoodProductRequest | null>;
  /**
   * リクエストを完了にし、リクエストしたユーザーへの通知を作る。同じ batch で行い、
   * どちらも未完了のときだけ反映する。完了にできなければ（すでに完了なら）false
   */
  complete(
    id: string,
    notification: CatalogRequestCompletedNotification,
  ): Promise<boolean>;
}
