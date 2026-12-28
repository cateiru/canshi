import { eq, inArray, or, type SQLWrapper } from "drizzle-orm";
import type { getDb } from "@/db/client";
import { notifications } from "@/db/schema";
import {
  accessibleCatIdsQuery,
  accessibleHouseholdIdsQuery,
} from "@/features/households/infrastructure/queries";

/**
 * `accessibleNotificationsCondition` が使うバインドパラメーターの数。`inArray` を
 * `chunkForBoundParameters` で分割するときに、この数を予約する
 */
export const ACCESSIBLE_NOTIFICATIONS_CONDITION_PARAMETERS = 3;

/**
 * ユーザーが参照できる通知に一致する条件。猫についての通知はユーザーの家の猫の通知、
 * 家についての通知はユーザーが所属する家の通知、ユーザーについての通知はユーザー本人宛ての
 * 通知に限る。別の家・別のユーザーの通知は、存在しない通知と同じく一覧・更新の対象にしない。
 * バインドパラメーターとして userId を `ACCESSIBLE_NOTIFICATIONS_CONDITION_PARAMETERS` 個使う
 * （`userId` に外側のクエリのユーザーの列を渡したときは使わない）
 */
export function accessibleNotificationsCondition(
  db: ReturnType<typeof getDb>,
  userId: string | SQLWrapper,
) {
  return or(
    inArray(notifications.catId, accessibleCatIdsQuery(db, userId)),
    inArray(notifications.householdId, accessibleHouseholdIdsQuery(db, userId)),
    eq(notifications.userId, userId),
  );
}
