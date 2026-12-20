import {
  and,
  asc,
  count,
  eq,
  exists,
  gte,
  inArray,
  isNotNull,
  isNull,
  lt,
  lte,
  min,
  notExists,
  or,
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
  users,
} from "@/db/schema";
import { accessibleNotificationsCondition } from "@/features/notifications/infrastructure/access";
import {
  EMAIL_MAX_AGE_HOURS,
  MAX_EMAILS_PER_DAY,
  MAX_NOTIFICATIONS_PER_EMAIL,
} from "../domain/defaults";
import type {
  EmailClaim,
  EmailDeliveryRepository,
} from "../domain/emailDeliveryRepository";

const HOUR_MS = 60 * 60 * 1000;

function hoursBefore(now: Date, hours: number): Date {
  return new Date(now.getTime() - hours * HOUR_MS);
}

/** D1 に保存する `EmailDeliveryRepository`。`d1` を省略すると Next.js のリクエストの D1 を使う */
export function createEmailDeliveryRepository(
  d1?: D1Database,
): EmailDeliveryRepository {
  const db = getDb(d1);

  /** 未対応になった時刻。延期したお知らせは、期日が来たときに未対応に戻る */
  const pendingSince = sql<Date>`CASE WHEN ${notifications.status} = 'snoozed' THEN ${notifications.snoozedUntil} ELSE ${notifications.createdAt} END`;

  /**
   * `email_subscriptions` の行のユーザーに送る対象のお知らせに一致する条件。`email_subscriptions` と
   * `notifications` を結合したクエリの WHERE に使う
   */
  function sendableCondition(now: Date) {
    return and(
      accessibleNotificationsCondition(db, emailSubscriptions.userId),
      or(
        eq(notifications.status, "pending"),
        and(
          eq(notifications.status, "snoozed"),
          lte(notifications.snoozedUntil, now),
        ),
      ),
      gte(
        pendingSince,
        sql.param(
          hoursBefore(now, EMAIL_MAX_AGE_HOURS),
          notifications.createdAt,
        ),
      ),
      gte(pendingSince, emailSubscriptions.createdAt),
      notExists(
        db
          .select({ exists: sql`1` })
          .from(emailDeliveries)
          .where(
            and(
              eq(emailDeliveries.notificationId, notifications.id),
              eq(emailDeliveries.userId, emailSubscriptions.userId),
            ),
          ),
      ),
    );
  }

  /** 期限の切れていないテストメールの予約に一致する条件 */
  function activeTestRequestCondition(now: Date) {
    return gte(
      emailSubscriptions.testRequestedAt,
      hoursBefore(now, EMAIL_MAX_AGE_HOURS),
    );
  }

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
      .innerJoin(notifications, sendableCondition(now))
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

    async listRecipientIds(now, limit) {
      const rows = await db
        .select({ userId: emailSubscriptions.userId })
        .from(emailSubscriptions)
        .innerJoin(
          users,
          and(eq(users.id, emailSubscriptions.userId), isNotNull(users.email)),
        )
        .innerJoin(notifications, sendableCondition(now))
        .groupBy(emailSubscriptions.userId)
        .orderBy(min(pendingSince), asc(emailSubscriptions.userId))
        .limit(limit);
      return rows.map(({ userId }) => userId);
    },

    async listTestRecipientIds(now, limit) {
      const rows = await db
        .select({ userId: emailSubscriptions.userId })
        .from(emailSubscriptions)
        .innerJoin(
          users,
          and(eq(users.id, emailSubscriptions.userId), isNotNull(users.email)),
        )
        .where(activeTestRequestCondition(now))
        .orderBy(
          asc(emailSubscriptions.testRequestedAt),
          asc(emailSubscriptions.userId),
        )
        .limit(limit);
      return rows.map(({ userId }) => userId);
    },

    async findUnsentEmail(userId, now) {
      const rows = await db
        .select({
          address: users.email,
          id: notifications.id,
          title: notifications.title,
          body: notifications.body,
          url: notifications.url,
        })
        .from(emailSubscriptions)
        .innerJoin(users, eq(users.id, emailSubscriptions.userId))
        .innerJoin(notifications, sendableCondition(now))
        .where(eq(emailSubscriptions.userId, userId))
        .orderBy(asc(notifications.dueAt), asc(notifications.id))
        .limit(MAX_NOTIFICATIONS_PER_EMAIL);
      const address = rows[0]?.address;
      if (!address) {
        return null;
      }
      return {
        address,
        notifications: rows.map(({ id, title, body, url }) => ({
          id,
          title,
          body,
          url,
        })),
      };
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

    async findTestRequest(userId, now) {
      const [row] = await db
        .select({
          address: users.email,
          requestedAt: emailSubscriptions.testRequestedAt,
        })
        .from(emailSubscriptions)
        .innerJoin(users, eq(users.id, emailSubscriptions.userId))
        .where(
          and(
            eq(emailSubscriptions.userId, userId),
            activeTestRequestCondition(now),
          ),
        );
      return row?.address && row.requestedAt
        ? { address: row.address, requestedAt: row.requestedAt }
        : null;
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
