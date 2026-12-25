"use server";

import { requireUser } from "@/features/auth/presentation/session";
import { nextScheduledRunAt } from "@/features/notifications/domain/schedule";
import { RATE_LIMITED_MESSAGE } from "@/features/rate-limits/domain/rateLimitPolicy";
import { isRateLimited } from "@/features/rate-limits/infrastructure/rateLimiter";
import { logError } from "@/features/shared/logError";
import {
  requestTestPushForUser,
  subscribeToPush,
  unsubscribeFromPush,
} from "../application/mutations";
import { pushSubscribeSchema } from "../domain/subscriptionSchema";
import {
  INVALID_PUSH_SUBSCRIPTION_MESSAGE,
  PUSH_NOT_SUBSCRIBED_MESSAGE,
} from "./messages";

export type PushSubscriptionActionResult = { error?: string };

/**
 * クライアントの `pushManager.subscribe()` の結果を、ログイン中のユーザーの購読として登録する。
 * 購読には、そのユーザーの家の猫の通知だけを送る。フォームではなく
 * クライアントコンポーネント（`PushSubscriptionToggle`）から直接呼ぶ Server Action
 */
export async function subscribeToPushAction(
  input: unknown,
): Promise<PushSubscriptionActionResult> {
  const user = await requireUser();
  const parsed = pushSubscribeSchema.safeParse(input);
  if (!parsed.success) {
    return { error: INVALID_PUSH_SUBSCRIPTION_MESSAGE };
  }
  // 登録した購読には定期的に通知を送るため、短い時間に大量に登録されないよう、ユーザーごとに数える
  if (await isRateLimited("push-subscribe", { userId: user.id })) {
    return { error: RATE_LIMITED_MESSAGE };
  }

  try {
    await subscribeToPush(user.id, parsed.data);
    return {};
  } catch (error) {
    logError("Push購読の登録に失敗しました", error);
    return { error: "Push購読の登録に失敗しました" };
  }
}

/** ログイン中のユーザーの購読（とユーザーに紐付く前の購読）だけを解除する */
export async function unsubscribeFromPushAction(
  endpoint: string,
): Promise<PushSubscriptionActionResult> {
  const user = await requireUser();
  try {
    await unsubscribeFromPush(user.id, endpoint);
    return {};
  } catch (error) {
    logError("Push購読の解除に失敗しました", error);
    return { error: "Push購読の解除に失敗しました" };
  }
}

export type TestPushActionResult =
  | { error: string }
  // 次のスケジュール実行の時刻（ISO 8601）。この時刻ごろにテスト通知が届く
  | { scheduledAt: string };

/**
 * この端末（`endpoint`）へのテスト通知を、次のスケジュール実行で送るよう予約する。
 * 通常の通知と同じ経路（`src/workflows/notification.ts`）で送るため、すぐには届かない
 */
export async function requestTestPushAction(
  endpoint: string,
): Promise<TestPushActionResult> {
  const user = await requireUser();
  if (await isRateLimited("test-push", { userId: user.id })) {
    return { error: RATE_LIMITED_MESSAGE };
  }
  try {
    const result = await requestTestPushForUser(user.id, endpoint);
    if (result.outcome === "not-subscribed") {
      return { error: PUSH_NOT_SUBSCRIBED_MESSAGE };
    }
    return { scheduledAt: nextScheduledRunAt(new Date()).toISOString() };
  } catch (error) {
    logError("テスト通知の予約に失敗しました", error);
    return { error: "テスト通知の予約に失敗しました" };
  }
}
