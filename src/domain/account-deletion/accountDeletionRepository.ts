import type {
  AccountDeletionHousehold,
  HouseholdSuccessor,
} from "./accountDeletion";

/** アカウントと一緒に消した行が指していた、R2 のファイル */
export type RemovedFiles = {
  /** 写真・動画の本体とサムネイル */
  mediaObjectKeys: string[];
  /** 記録の出力の zip */
  recordExportObjectKeys: string[];
};

export interface AccountDeletionRepository {
  /**
   * ユーザーを削除する。家の扱いは `households`、引き継ぐ人は `successors` に従う。
   * 入っている家・削除される家のメンバーとねこ・引き継ぐ人が `households`・`successors` と
   * 違っていれば、何も変えずに null を返す
   */
  remove(
    userId: string,
    households: readonly AccountDeletionHousehold[],
    successors: readonly HouseholdSuccessor[],
  ): Promise<RemovedFiles | null>;
}
