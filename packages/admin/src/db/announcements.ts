import { and, desc, eq, isNull, sql } from "drizzle-orm";
import { announcementNotificationBody } from "../announcements/send";
import type { SendAnnouncementRequest } from "../api/types";
import {
  ANNOUNCEMENT_LIST_LIMIT,
  type Announcement,
  type AnnouncementSummary,
} from "../models";
import type { AdminDb } from "./client";
import { announcements, notifications, users } from "./schema";

/**
 * 運営からのお知らせ（`announcements`）の一覧・詳細と送信。`queries.ts` と同じく、メインアプリの
 * Drizzle スキーマで読み書きする
 */

/** `notifications.due_at` は、日本時間の時計の数字をそのまま UTC として保存する（メインアプリの規約） */
const JST_OFFSET_MS = 9 * 60 * 60 * 1000;

/** 送ったお知らせ。送った日時の新しい順に `ANNOUNCEMENT_LIST_LIMIT` 件まで返す */
export function listAnnouncements(db: AdminDb): Promise<AnnouncementSummary[]> {
  return db
    .select({
      id: announcements.id,
      title: announcements.title,
      sendsPush: announcements.sendsPush,
      sendsEmail: announcements.sendsEmail,
      createdAt: announcements.createdAt,
    })
    .from(announcements)
    .orderBy(desc(announcements.createdAt), desc(sql`${announcements}.rowid`))
    .limit(ANNOUNCEMENT_LIST_LIMIT);
}

/** 送ったお知らせの詳細。見つからなければ null */
export async function getAnnouncement(
  db: AdminDb,
  id: string,
): Promise<Announcement | null> {
  const [announcement] = await db
    .select()
    .from(announcements)
    .where(eq(announcements.id, id));
  return announcement ?? null;
}

export type SendAnnouncementResult = "sent" | "already-sent" | "conflict";

/**
 * お知らせを保存し、今のすべてのユーザーへの通知（`announcement`）を作る。1 つの batch で行い、片方だけが
 * 残らないようにする。通知は、同じ ID のお知らせがまだないときだけ作るため、お知らせより先に INSERT する。
 * 同じ ID で同じ内容を送り直しても何もせず（`already-sent`）、その間に登録したユーザーにも通知しない。
 * 内容が違えば `conflict` を返す。
 *
 * プッシュ通知・メールは、メインアプリの次の定期送信が `sends_push`・`sends_email` を見て送る。
 * 通知の URL は、メインアプリの詳細のページ（`src/app/announcements/[announcementId]/page.tsx`）に揃える
 */
export async function sendAnnouncement(
  db: AdminDb,
  values: SendAnnouncementRequest,
): Promise<SendAnnouncementResult> {
  const { id, title, body } = values;
  const dueAt = new Date(Date.now() + JST_OFFSET_MS);
  const [, added] = await db.batch([
    // INSERT ... SELECT では列の既定値が使われないため、すべての列の値をテーブル定義の順に並べる
    db.insert(notifications).select(
      db
        .select({
          id: sql`lower(hex(randomblob(16)))`.as("id"),
          catId: sql`NULL`.as("catId"),
          householdId: sql`NULL`.as("householdId"),
          userId: users.id,
          kind: sql`'announcement'`.as("kind"),
          referenceId: sql`${id}`.as("referenceId"),
          dedupeKey: sql`${`announcement:${id}:`} || ${users.id}`.as(
            "dedupeKey",
          ),
          title: sql`${title}`.as("title"),
          body: sql`${announcementNotificationBody(body)}`.as("body"),
          url: sql`${`/announcements/${id}`}`.as("url"),
          dueAt: sql`${sql.param(dueAt, notifications.dueAt)}`.as("dueAt"),
          status: sql`'pending'`.as("status"),
          snoozedUntil: sql`NULL`.as("snoozedUntil"),
          readAt: sql`NULL`.as("readAt"),
          pushedAt: sql`NULL`.as("pushedAt"),
          createdAt: sql`(unixepoch())`.as("createdAt"),
          updatedAt: sql`(unixepoch())`.as("updatedAt"),
        })
        .from(users)
        .where(
          and(
            // アカウントを削除したユーザーには送らない
            isNull(users.deletedAt),
            sql`NOT EXISTS (SELECT 1 FROM ${announcements} WHERE ${announcements.id} = ${id})`,
          ),
        ),
    ),
    db
      .insert(announcements)
      .values(values)
      .onConflictDoNothing()
      .returning({ id: announcements.id }),
  ]);
  if (added.length > 0) {
    return "sent";
  }
  const existing = await getAnnouncement(db, id);
  return existing?.title === title &&
    existing.body === body &&
    existing.sendsPush === values.sendsPush &&
    existing.sendsEmail === values.sendsEmail
    ? "already-sent"
    : "conflict";
}
