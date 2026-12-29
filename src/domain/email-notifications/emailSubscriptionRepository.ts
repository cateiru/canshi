/** テストメールの予約の結果 */
export type RequestTestEmailResult =
  { outcome: "requested" } | { outcome: "not-subscribed" };

/**
 * お知らせをメールでも受け取るユーザーの保存先。実装は
 * `src/features/email-notifications/infrastructure/emailSubscriptionRepository.ts`
 */
export interface EmailSubscriptionRepository {
  /** メールでも受け取るようにする。すでに受け取っているときは、始めた日時を変えない */
  subscribe(userId: string): Promise<void>;
  /** メールで受け取らないようにする。予約したテストメールも取り消す */
  unsubscribe(userId: string): Promise<void>;
  /** テストメールを予約する。すでに予約があれば、予約の日時だけを新しくする */
  requestTest(
    userId: string,
    requestedAt: Date,
  ): Promise<RequestTestEmailResult>;
}
