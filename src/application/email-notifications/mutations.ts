import type { RequestTestEmailResult } from "@/domain/email-notifications/emailSubscriptionRepository";
import { createEmailSubscriptionRepository } from "@/infrastructure/email-notifications/emailSubscriptionRepository";

/*
 * お知らせをメールでも受け取るかの設定（ユースケース）。ユーザーはログイン中のユーザー（呼び出し側で確かめる）。
 * 送る処理は `./sendEmails.ts`
 */

/** お知らせをメールでも受け取るか（オン・オフ）を変える */
export async function setEmailNotificationEnabled(
  userId: string,
  isEnabled: boolean,
  d1: D1Database,
): Promise<void> {
  const repository = createEmailSubscriptionRepository(d1);
  await (isEnabled
    ? repository.subscribe(userId)
    : repository.unsubscribe(userId));
}

/** ユーザーへのテストメールを、次のスケジュール実行で送るよう予約する */
export function requestTestEmail(
  userId: string,
  now: Date,
  d1: D1Database,
): Promise<RequestTestEmailResult> {
  return createEmailSubscriptionRepository(d1).requestTest(userId, now);
}
