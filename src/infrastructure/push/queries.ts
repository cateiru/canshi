import {
  and,
  asc,
  eq,
  inArray,
  isNotNull,
  isNull,
  lte,
  or,
  sql,
} from "drizzle-orm";
import { chunkForBoundParameters } from "@/db/batch";
import { getDb } from "@/db/client";
import {
  cats,
  householdMembers,
  type Notification,
  notifications,
  type PushDelivery,
  pushDeliveries,
  pushSubscriptions,
} from "@/db/schema";
import type { UserCatAccess, UserHouseholdAccess } from "@/domain/push/targets";
import { sendableOnChannel } from "@/infrastructure/announcements/channels";

/** 通知を送りうる購読（ユーザーに紐付いたもの）の一覧 */
export async function listPushSubscriptions(d1: D1Database) {
  const db = getDb(d1);
  return db
    .select()
    .from(pushSubscriptions)
    .where(isNotNull(pushSubscriptions.userId));
}

/**
 * 購読しているユーザーと、そのユーザーが参照できる猫（所属する家の猫）の組の一覧。
 * 通知ごとの送り先を `selectPushTargets`（`./targets`）で絞り込むために使う
 */
export async function listCatAccessesOfSubscribers(
  d1: D1Database,
): Promise<UserCatAccess[]> {
  const db = getDb(d1);
  return db
    .selectDistinct({ userId: householdMembers.userId, catId: cats.id })
    .from(householdMembers)
    .innerJoin(cats, eq(cats.householdId, householdMembers.householdId))
    .where(
      inArray(
        householdMembers.userId,
        db
          .select({ userId: pushSubscriptions.userId })
          .from(pushSubscriptions)
          .where(isNotNull(pushSubscriptions.userId)),
      ),
    );
}

/**
 * 購読しているユーザーと、そのユーザーが所属する家の組の一覧。家についての通知の送り先を
 * `selectPushTargets`（`./targets`）で絞り込むために使う
 */
export async function listHouseholdAccessesOfSubscribers(
  d1: D1Database,
): Promise<UserHouseholdAccess[]> {
  const db = getDb(d1);
  return db
    .selectDistinct({
      userId: householdMembers.userId,
      householdId: householdMembers.householdId,
    })
    .from(householdMembers)
    .where(
      inArray(
        householdMembers.userId,
        db
          .select({ userId: pushSubscriptions.userId })
          .from(pushSubscriptions)
          .where(isNotNull(pushSubscriptions.userId)),
      ),
    );
}

/**
 * 指定した通知に対して、すでに送信が完了している (notification_id, subscription_id) の組。
 * 前回のスケジュール実行で一部の購読だけ送信できた通知を再試行する際、成功済みの購読へ
 * 重複送信しないために使う（`src/workflows/notification.ts` 参照）。運営からのお知らせではユーザーの数だけ
 * 通知が同時にできるため、ID を D1 のバインドパラメーターの上限に収まるよう分けて読む
 */
export async function listPushDeliveries(
  notificationIds: string[],
  d1: D1Database,
) {
  const db = getDb(d1);
  const chunks: Pick<PushDelivery, "notificationId" | "subscriptionId">[][] =
    [];
  for (const ids of chunkForBoundParameters(notificationIds)) {
    chunks.push(
      await db
        .select({
          notificationId: pushDeliveries.notificationId,
          subscriptionId: pushDeliveries.subscriptionId,
        })
        .from(pushDeliveries)
        .where(inArray(pushDeliveries.notificationId, ids)),
    );
  }
  return chunks.flat();
}

/**
 * 通知を、Push で送り終えたもの（これ以上送らないもの）にする。ごはんのリマインダーは同じ通知を
 * 1 時間ごとに書き換えて送り直すため（`resendFeedingReminder`）、送信が長引いている間に次の回へ
 * 進んでいることがある。送った回の `dueAt` のままの通知だけを変え、まだ送っていない回を送信済みにしない
 */
export async function markNotificationsPushed(
  sent: readonly Pick<Notification, "id" | "dueAt">[],
  pushedAt: Date,
  d1: D1Database,
): Promise<void> {
  const db = getDb(d1);
  // 運営からのお知らせは、同じ `dueAt` の通知がユーザーの数だけあるため、`dueAt` ごとにまとめて変える
  const byDueAt = Map.groupBy(sent, ({ dueAt }) => dueAt.getTime());
  for (const [dueAt, group] of byDueAt) {
    // `set` の送信日時と `dueAt` の分（2 個）を予約する
    for (const ids of chunkForBoundParameters(
      group.map(({ id }) => id),
      2,
    )) {
      await db
        .update(notifications)
        .set({ pushedAt })
        .where(
          and(
            inArray(notifications.id, ids),
            eq(notifications.dueAt, new Date(dueAt)),
          ),
        );
    }
  }
}

/**
 * まだ Push 送信していない（`pushed_at` が NULL）未対応の通知一覧。
 * `src/infrastructure/notifications/queries.ts` の `listNotificationPage`（`pending`）と同じ
 * 未対応判定に、送信済みかどうかの条件を加えたもの。Push で送らないと選んだ運営からのお知らせは含めない。
 * お知らせはユーザーの数だけ同時にできるため、ごはんの時間などの通知が遅れないよう最後に並べる
 */
export async function listUnpushedNotifications(now: Date, d1: D1Database) {
  const db = getDb(d1);
  return db
    .select()
    .from(notifications)
    .where(
      and(
        isNull(notifications.pushedAt),
        sendableOnChannel(db, "push"),
        or(
          eq(notifications.status, "pending"),
          and(
            eq(notifications.status, "snoozed"),
            lte(notifications.snoozedUntil, now),
          ),
        ),
      ),
    )
    .orderBy(
      sql`${notifications.kind} = 'announcement'`,
      asc(notifications.createdAt),
    );
}
