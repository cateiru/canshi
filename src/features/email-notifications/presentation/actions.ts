"use server";

import { requireUser } from "@/features/auth/presentation/session";
import { nextScheduledRunAt } from "@/features/notifications/domain/schedule";
import { RATE_LIMITED_MESSAGE } from "@/features/rate-limits/domain/rateLimitPolicy";
import { isRateLimited } from "@/features/rate-limits/infrastructure/rateLimiter";
import { logError } from "@/features/shared/logError";
import {
  requestTestEmail,
  setEmailNotificationEnabled,
} from "../application/mutations";
import { canUseEmailNotifications } from "../domain/availability";
import {
  EMAIL_NOT_SUBSCRIBED_MESSAGE,
  EMAIL_NOTIFICATION_UNAVAILABLE_MESSAGE,
} from "./messages";
import { unsubscribeByToken } from "./unsubscribe";

export type EmailNotificationActionResult = { error?: string };

/**
 * ログイン中のユーザーが、お知らせをメールでも受け取るかを変える。フォームではなく
 * クライアントコンポーネント（`EmailNotificationToggle`）から直接呼ぶ Server Action
 */
export async function setEmailNotificationEnabledAction(
  isEnabled: boolean,
): Promise<EmailNotificationActionResult> {
  const user = await requireUser();
  if (!canUseEmailNotifications(user.role)) {
    return { error: EMAIL_NOTIFICATION_UNAVAILABLE_MESSAGE };
  }
  // Server Action の引数は、型どおりとは限らない
  if (typeof isEnabled !== "boolean") {
    return { error: "メールでの通知の設定が正しくありません" };
  }
  try {
    await setEmailNotificationEnabled(user.id, isEnabled);
    return {};
  } catch (error) {
    logError("メールでの通知の設定の保存に失敗しました", error);
    return { error: "メールでの通知の設定に失敗しました" };
  }
}

export type TestEmailActionResult =
  | { error: string }
  // 次のスケジュール実行の時刻（ISO 8601）。この時刻ごろにテストメールが届く
  | { scheduledAt: string };

/**
 * ログイン中のユーザーへのテストメールを、次のスケジュール実行で送るよう予約する。
 * お知らせと同じ経路（`src/workflows/notification.ts`）で送るため、すぐには届かない
 */
export async function requestTestEmailAction(): Promise<TestEmailActionResult> {
  const user = await requireUser();
  if (!canUseEmailNotifications(user.role)) {
    return { error: EMAIL_NOTIFICATION_UNAVAILABLE_MESSAGE };
  }
  if (await isRateLimited("test-email", { userId: user.id })) {
    return { error: RATE_LIMITED_MESSAGE };
  }
  try {
    const now = new Date();
    const result = await requestTestEmail(user.id, now);
    if (result.outcome === "not-subscribed") {
      return { error: EMAIL_NOT_SUBSCRIBED_MESSAGE };
    }
    return { scheduledAt: nextScheduledRunAt(now).toISOString() };
  } catch (error) {
    logError("テストメールの予約に失敗しました", error);
    return { error: "テストメールの予約に失敗しました" };
  }
}

/**
 * メールの配信停止のページ（`src/app/unsubscribe/[token]/page.tsx`）で、メールを止める。ログインしていなくても
 * 使えるよう、URL のトークンで誰のメールかを確かめる。権限が変わっていても止められるよう、権限は確かめない
 */
export async function unsubscribeFromEmailAction(
  token: string,
): Promise<EmailNotificationActionResult> {
  try {
    // Server Action の引数は、型どおりとは限らない
    if (typeof token !== "string" || !(await unsubscribeByToken(token))) {
      return { error: "このリンクではメールを止められません" };
    }
    return {};
  } catch (error) {
    logError("お知らせのメールの配信停止に失敗しました", error);
    return {
      error:
        "メールを止められませんでした。時間をおいて、もう一度お試しください",
    };
  }
}
