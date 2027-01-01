import { sql } from "drizzle-orm";
import { index, integer, sqliteTable, text } from "drizzle-orm/sqlite-core";
import { users } from "./users";

/**
 * ログインしている端末（#1220）。1 回のログインを 1 行で持つ。
 *
 * 端末は、短命なセッショントークンと、それを作り直すためのリフレッシュトークンを持つ。作り直すと両方が新しくなり、
 * 期限も延びるため、使い続けている端末はログアウトされない（`src/infrastructure/auth/sessions.ts`）。
 * DB には、どちらもハッシュ（SHA-256）だけを持つ。DB が漏れてもトークンを復元できないようにする。
 * ログアウトで行を削除すると、どちらのトークンも直ちに使えなくなる
 */
export const loginSessions = sqliteTable(
  "login_sessions",
  {
    // トークンを作り直しても変わらない。端末一覧で個別にログアウトするときに、端末を指す
    id: text("id")
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    userId: text("user_id")
      .notNull()
      .references(() => users.id),
    // ログインしたときのブラウザの User-Agent（長さを切り詰めて保存する）。端末一覧で
    // 端末名に変換して表示する。スマホアプリでは、アプリを更新すると今の版のものに変える
    // （使われている版を知るため）
    userAgent: text("user_agent"),
    sessionTokenHash: text("session_token_hash").notNull().unique(),
    sessionExpiresAt: integer("session_expires_at", {
      mode: "timestamp",
    }).notNull(),
    refreshTokenHash: text("refresh_token_hash").notNull().unique(),
    // この日時を過ぎると、ログインし直すまで使えない
    refreshExpiresAt: integer("refresh_expires_at", {
      mode: "timestamp",
    }).notNull(),
    // 1 つ前のリフレッシュトークンと、それから今のトークンを求めるための乱数。同時に送られたリクエストや、
    // 応答を受け取れなかった端末に、もう一度同じトークンを返すために使う。まだ作り直していなければ NULL
    previousRefreshTokenHash: text("previous_refresh_token_hash").unique(),
    refreshSalt: text("refresh_salt"),
    // 今のトークンを作った日時（はじめはログインした日時）。端末一覧に「最終アクセス日」として表示する
    refreshedAt: integer("refreshed_at", { mode: "timestamp" }).notNull(),
    // ログインした日時
    createdAt: integer("created_at", { mode: "timestamp" })
      .notNull()
      .default(sql`(unixepoch())`),
  },
  (table) => [index("login_sessions_user_id_idx").on(table.userId)],
);

export type LoginSession = typeof loginSessions.$inferSelect;
export type NewLoginSession = typeof loginSessions.$inferInsert;
