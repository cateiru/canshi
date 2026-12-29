import { and, eq, gte, lte, notExists, or, sql } from "drizzle-orm";
import type { getDb } from "@/db/client";
import {
  emailDeliveries,
  emailSubscriptions,
  notifications,
} from "@/db/schema";
import { EMAIL_MAX_AGE_HOURS } from "@/domain/email-notifications/defaults";
import { sendableOnChannel } from "@/features/announcements/infrastructure/channels";
import { accessibleNotificationsCondition } from "@/features/notifications/infrastructure/access";

/*
 * メールで送る対象の条件。送る相手・中身の読み取り（`queries.ts`）と、送る前の確保
 * （`emailDeliveryRepository.ts`）で同じものを使う
 */

const HOUR_MS = 60 * 60 * 1000;

export function hoursBefore(now: Date, hours: number): Date {
  return new Date(now.getTime() - hours * HOUR_MS);
}

/** 未対応になった時刻。延期したお知らせは、期日が来たときに未対応に戻る */
export const pendingSince = sql<Date>`CASE WHEN ${notifications.status} = 'snoozed' THEN ${notifications.snoozedUntil} ELSE ${notifications.createdAt} END`;

/**
 * `email_subscriptions` の行のユーザーに送る対象のお知らせに一致する条件。`email_subscriptions` と
 * `notifications` を結合したクエリの WHERE に使う。メールで送らないと選んだ運営からのお知らせは含めない
 */
export function sendableCondition(db: ReturnType<typeof getDb>, now: Date) {
  return and(
    accessibleNotificationsCondition(db, emailSubscriptions.userId),
    sendableOnChannel(db, "email"),
    or(
      eq(notifications.status, "pending"),
      and(
        eq(notifications.status, "snoozed"),
        lte(notifications.snoozedUntil, now),
      ),
    ),
    gte(
      pendingSince,
      sql.param(hoursBefore(now, EMAIL_MAX_AGE_HOURS), notifications.createdAt),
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
export function activeTestRequestCondition(now: Date) {
  return gte(
    emailSubscriptions.testRequestedAt,
    hoursBefore(now, EMAIL_MAX_AGE_HOURS),
  );
}
