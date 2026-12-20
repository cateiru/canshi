import { and, asc, eq, inArray, isNotNull, min } from "drizzle-orm";
import { getDb } from "@/db/client";
import { emailSubscriptions, notifications, users } from "@/db/schema";
import { EMAIL_NOTIFICATION_ROLES } from "../domain/availability";
import { MAX_NOTIFICATIONS_PER_EMAIL } from "../domain/defaults";
import type { EmailNotification } from "../domain/emailMessage";
import {
  activeTestRequestCondition,
  pendingSince,
  sendableCondition,
} from "./conditions";

/** ユーザーにまだメールで送っていないお知らせと、宛先 */
export type UnsentEmail = {
  address: string;
  notifications: (EmailNotification & { id: string })[];
};

/** 予約されたテストメールと、宛先 */
export type EmailTestRequest = { address: string; requestedAt: Date };

/**
 * メールを送れるユーザーに一致する条件。メールアドレスがあり、メールでの通知を使える権限
 * （`canUseEmailNotifications`）のユーザーに限る。使えない権限のユーザーがメールをオンにしていても送らない
 */
const recipientCondition = and(
  eq(users.id, emailSubscriptions.userId),
  isNotNull(users.email),
  inArray(users.role, EMAIL_NOTIFICATION_ROLES),
);

/** 送る対象のお知らせがあるユーザーの ID を、待っている時間の長い順に `limit` 件まで返す */
export async function listRecipientIds(
  now: Date,
  limit: number,
  d1?: D1Database,
): Promise<string[]> {
  const db = getDb(d1);
  const rows = await db
    .select({ userId: emailSubscriptions.userId })
    .from(emailSubscriptions)
    .innerJoin(users, recipientCondition)
    .innerJoin(notifications, sendableCondition(db, now))
    .groupBy(emailSubscriptions.userId)
    .orderBy(min(pendingSince), asc(emailSubscriptions.userId))
    .limit(limit);
  return rows.map(({ userId }) => userId);
}

/** テストメールを予約しているユーザーの ID を、予約の古い順に `limit` 件まで返す */
export async function listTestRecipientIds(
  now: Date,
  limit: number,
  d1?: D1Database,
): Promise<string[]> {
  const db = getDb(d1);
  const rows = await db
    .select({ userId: emailSubscriptions.userId })
    .from(emailSubscriptions)
    .innerJoin(users, recipientCondition)
    .where(activeTestRequestCondition(now))
    .orderBy(
      asc(emailSubscriptions.testRequestedAt),
      asc(emailSubscriptions.userId),
    )
    .limit(limit);
  return rows.map(({ userId }) => userId);
}

/** ユーザーへ送るお知らせと宛先。送るものがなければ null */
export async function findUnsentEmail(
  userId: string,
  now: Date,
  d1?: D1Database,
): Promise<UnsentEmail | null> {
  const db = getDb(d1);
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
    .innerJoin(notifications, sendableCondition(db, now))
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
}

/** ユーザーのテストメールの予約。期限が切れたものは返さない */
export async function findTestRequest(
  userId: string,
  now: Date,
  d1?: D1Database,
): Promise<EmailTestRequest | null> {
  const db = getDb(d1);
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
}

/** ユーザーが、お知らせをメールでも受け取っているか */
export async function isSubscribedToEmail(
  userId: string,
  d1?: D1Database,
): Promise<boolean> {
  const rows = await getDb(d1)
    .select({ userId: emailSubscriptions.userId })
    .from(emailSubscriptions)
    .where(eq(emailSubscriptions.userId, userId));
  return rows.length > 0;
}
