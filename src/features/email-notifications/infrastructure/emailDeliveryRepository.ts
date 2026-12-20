import {
  and,
  asc,
  count,
  eq,
  gte,
  inArray,
  isNotNull,
  isNull,
  lt,
  lte,
  min,
  notExists,
  or,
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
import type { EmailDeliveryRepository } from "../domain/emailDeliveryRepository";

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

  return {
    async reserveSend(now) {
      const id = crypto.randomUUID();
      // 数えることと枠を取ることを 1 つの文にして、スケジュール実行が重なっても上限を超えないようにする
      const rows = await db
        .insert(emailSends)
        .select(
          db
            .select({
              id: sql`${id}`.as("id"),
              createdAt: sql`(unixepoch())`.as("createdAt"),
            })
            .from(
              db
                .select({ count: count().as("count") })
                .from(emailSends)
                .where(gte(emailSends.createdAt, hoursBefore(now, 24)))
                .as("recent"),
            )
            .where(sql`"recent"."count" < ${MAX_EMAILS_PER_DAY}`),
        )
        .returning({ id: emailSends.id });
      return rows.length > 0 ? id : null;
    },

    async cancelSend(sendId) {
      await db.delete(emailSends).where(eq(emailSends.id, sendId));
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
      const rows = await db
        .insert(emailDeliveries)
        .select(
          db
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
              ),
            ),
        )
        .onConflictDoNothing()
        .returning({ notificationId: emailDeliveries.notificationId });
      return rows.map(({ notificationId }) => notificationId);
    },

    async release(userId, notificationIds) {
      await db
        .delete(emailDeliveries)
        .where(
          and(
            eq(emailDeliveries.userId, userId),
            inArray(emailDeliveries.notificationId, notificationIds),
          ),
        );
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

    async claimTestRequest(userId, requestedAt) {
      const rows = await db
        .update(emailSubscriptions)
        .set({ testRequestedAt: null })
        .where(
          and(
            eq(emailSubscriptions.userId, userId),
            eq(emailSubscriptions.testRequestedAt, requestedAt),
          ),
        )
        .returning({ userId: emailSubscriptions.userId });
      return rows.length > 0;
    },

    async restoreTestRequest(userId, requestedAt) {
      await db
        .update(emailSubscriptions)
        .set({ testRequestedAt: requestedAt })
        .where(
          and(
            eq(emailSubscriptions.userId, userId),
            isNull(emailSubscriptions.testRequestedAt),
          ),
        );
    },
  };
}
