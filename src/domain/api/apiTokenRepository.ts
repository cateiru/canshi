import type { ApiTokenContent } from "./apiToken";

/**
 * API トークンの保存先。トークンはハッシュだけを保存する。
 * 実装は `src/features/api/infrastructure/apiTokenRepository.ts`
 */
export interface ApiTokenRepository {
  /** トークンを追加し、ID を返す */
  add(userId: string, content: ApiTokenContent): Promise<string>;
  /**
   * 書き込みを許可するかを変える。ユーザーのトークンが見つからない・前の版の API のトークンなら false
   */
  updateCanWrite(
    userId: string,
    id: string,
    canWrite: boolean,
  ): Promise<boolean>;
  /** トークンと、そのアクセス履歴を削除する。ユーザーのトークンが見つからなければ false */
  remove(userId: string, id: string): Promise<boolean>;
}
