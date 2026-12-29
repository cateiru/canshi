import {
  and,
  count,
  eq,
  exists,
  gte,
  inArray,
  isNull,
  lt,
  type SQL,
  type SQLWrapper,
  sql,
} from "drizzle-orm";
import { getDb } from "@/db/client";
import {
  emailDeliveries,
  emailSends,
  emailSubscriptions,
  notifications,
} from "@/db/schema";
import { MAX_EMAILS_PER_DAY } from "@/domain/email-notifications/defaults";
import type {
  EmailClaim,
  EmailDeliveryRepository,
} from "@/domain/email-notifications/emailDeliveryRepository";
import { hoursBefore, sendableCondition } from "./conditions";

/** D1 に保存する `EmailDeliveryRepository` */
export function createEmailDeliveryRepository(
  d1: D1Database,
): EmailDeliveryRepository {
  const db = getDb(d1);

  /** `notificationIds` のうち、ユーザーに送る対象のお知らせを読むクエリ */
  function claimableNotifications(
    userId: string,
    notificationIds: string[],
    now: Date,
    condition?: SQL,
  ) {
    return db
      .select({
        notificationId: notifications.id,
        userId: emailSubscriptions.userId,
        createdAt: sql`(unixepoch())`.as("createdAt"),
      })
      .from(emailSubscriptions)
      .innerJoin(notifications, sendableCondition(db, now))
      .where(
        and(
          eq(emailSubscriptions.userId, userId),
          // `MAX_NOTIFICATIONS_PER_EMAIL` 件までなので、D1 のバインドパラメーターの上限に収まる
          inArray(notifications.id, notificationIds),
          condition,
        ),
      );
  }

  /** 予約されたテストメールの行に一致する条件 */
  function testRequestCondition(userId: string, requestedAt: Date) {
    return and(
      eq(emailSubscriptions.userId, userId),
      eq(emailSubscriptions.testRequestedAt, requestedAt),
    );
  }

  /** 直近 24 時間に送った数を読むクエリ */
  function recentSends(now: Date) {
    return db
      .select({ count: count().as("count") })
      .from(emailSends)
      .where(gte(emailSends.createdAt, hoursBefore(now, 24)));
  }

  /** 1 日に送る上限に達しておらず、`target`（送るもの）があるときだけ、枠を 1 つ取る文 */
  function reserveSendStatement(sendId: string, target: SQLWrapper, now: Date) {
    return db.insert(emailSends).select(
      db
        .select({
          id: sql`${sendId}`.as("id"),
          createdAt: sql`(unixepoch())`.as("createdAt"),
        })
        .from(recentSends(now).as("recent"))
        .where(
          and(sql`"recent"."count" < ${MAX_EMAILS_PER_DAY}`, exists(target)),
        ),
    );
  }

  /** 同じ batch の前の文で、枠を取れたことを確かめる条件 */
  function sendReserved(sendId: string) {
    return exists(
      db
        .select({ exists: sql`1` })
        .from(emailSends)
        .where(eq(emailSends.id, sendId)),
    );
  }

  function cancelSendStatement(sendId: string) {
    return db.delete(emailSends).where(eq(emailSends.id, sendId));
  }

  /** 確保できなかった理由。`sent` は、直近 24 時間に送った数 */
  function unclaimed(sent: number): EmailClaim<never> {
    return {
      status: sent >= MAX_EMAILS_PER_DAY ? "limit-reached" : "unavailable",
    };
  }

  return {
    async cancelSend(sendId) {
      await cancelSendStatement(sendId);
    },

    async deleteExpiredSends(now) {
      await db
        .delete(emailSends)
        .where(lt(emailSends.createdAt, hoursBefore(now, 24)));
    },

    async claim(userId, notificationIds, now) {
      const sendId = crypto.randomUUID();
      const [, rows, [recent]] = await db.batch([
        reserveSendStatement(
          sendId,
          claimableNotifications(userId, notificationIds, now),
          now,
        ),
        db
          .insert(emailDeliveries)
          .select(
            claimableNotifications(
              userId,
              notificationIds,
              now,
              sendReserved(sendId),
            ),
          )
          .onConflictDoNothing()
          .returning({ notificationId: emailDeliveries.notificationId }),
        recentSends(now),
      ]);
      return rows.length > 0
        ? {
            status: "claimed",
            sendId,
            notificationIds: rows.map(({ notificationId }) => notificationId),
          }
        : unclaimed(recent?.count ?? 0);
    },

    async release(sendId, userId, notificationIds) {
      await db.batch([
        cancelSendStatement(sendId),
        db
          .delete(emailDeliveries)
          .where(
            and(
              eq(emailDeliveries.userId, userId),
              inArray(emailDeliveries.notificationId, notificationIds),
            ),
          ),
      ]);
    },

    async claimTestRequest(userId, requestedAt, now) {
      const sendId = crypto.randomUUID();
      const [, rows, [recent]] = await db.batch([
        reserveSendStatement(
          sendId,
          db
            .select({ exists: sql`1` })
            .from(emailSubscriptions)
            .where(testRequestCondition(userId, requestedAt)),
          now,
        ),
        db
          .update(emailSubscriptions)
          .set({ testRequestedAt: null })
          .where(
            and(
              testRequestCondition(userId, requestedAt),
              sendReserved(sendId),
            ),
          )
          .returning({ userId: emailSubscriptions.userId }),
        recentSends(now),
      ]);
      return rows.length > 0
        ? { status: "claimed", sendId }
        : unclaimed(recent?.count ?? 0);
    },

    async restoreTestRequest(sendId, userId, requestedAt) {
      await db.batch([
        cancelSendStatement(sendId),
        db
          .update(emailSubscriptions)
          .set({ testRequestedAt: requestedAt })
          .where(
            and(
              eq(emailSubscriptions.userId, userId),
              isNull(emailSubscriptions.testRequestedAt),
            ),
          ),
      ]);
    },
  };
}
