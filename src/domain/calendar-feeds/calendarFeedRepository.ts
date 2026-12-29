/**
 * カレンダーの購読 URL の保存先。トークンはハッシュだけを保存する。
 * 実装は `src/features/calendar-feeds/infrastructure/calendarFeedRepository.ts`
 */
export interface CalendarFeedRepository {
  /**
   * ユーザーの購読 URL のトークンのハッシュを保存する。まだなければ作り、あれば差し替える
   * （前のトークンは使えなくなる）
   */
  upsert(userId: string, tokenHash: string, now: Date): Promise<void>;
  /** ユーザーの購読 URL を削除する。見つからなければ false */
  remove(userId: string): Promise<boolean>;
  /**
   * カレンダーアプリが読んだ日時を、読むのに使ったトークンのハッシュで記録する（作り直した後に、
   * 前のトークンで読んだ日時を残さないため）。前回の記録から `intervalSeconds` 以内なら更新しない
   */
  recordAccess(
    tokenHash: string,
    now: Date,
    intervalSeconds: number,
  ): Promise<void>;
}
