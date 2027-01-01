import { sql } from "drizzle-orm";
import { integer, sqliteTable, text } from "drizzle-orm/sqlite-core";
import { users } from "./users";

/**
 * カレンダーの購読 URL（#452）。Google カレンダーなどのカレンダーアプリに URL を登録すると、
 * ユーザーが参照できるねこの掃除・通院などの予定を iCalendar で読める
 * （`src/application/calendar-feeds`）。ユーザーごとに 1 つ持つ。
 *
 * カレンダーアプリはログインできないため、URL に含めたトークンで認証する。トークンそのものは保存せず、
 * そのハッシュ（SHA-256）を持つ（`login_sessions`・`api_tokens` と同じ）ため、URL を表示できるのは
 * 発行したときだけ。作り直すとハッシュを差し替え、前の URL は使えなくなる
 */
export const calendarFeeds = sqliteTable("calendar_feeds", {
  id: text("id")
    .primaryKey()
    .$defaultFn(() => crypto.randomUUID()),
  userId: text("user_id")
    .notNull()
    .unique()
    .references(() => users.id),
  tokenHash: text("token_hash").notNull().unique(),
  // カレンダーアプリが最後に読んだ日時。読むたびに書き込まないよう、間を空けて更新する。まだ読まれていなければ NULL
  lastAccessedAt: integer("last_accessed_at", { mode: "timestamp" }),
  createdAt: integer("created_at", { mode: "timestamp" })
    .notNull()
    .default(sql`(unixepoch())`),
  // URL を作り直した日時
  updatedAt: integer("updated_at", { mode: "timestamp" })
    .notNull()
    .default(sql`(unixepoch())`),
});

export type CalendarFeed = typeof calendarFeeds.$inferSelect;
export type NewCalendarFeed = typeof calendarFeeds.$inferInsert;
