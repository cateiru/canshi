import { sql } from "drizzle-orm";
import { integer, sqliteTable, text } from "drizzle-orm/sqlite-core";
import { users } from "./users";

/**
 * お知らせをメールでも受け取るユーザー（#717）。行がある＝メールでも受け取る。オフにしたら行を消す。
 * 宛先は `users.email`（ログインに使うメールアドレス）で、ここには持たない
 */
export const emailSubscriptions = sqliteTable("email_subscriptions", {
  userId: text("user_id")
    .primaryKey()
    .references(() => users.id, { onDelete: "cascade" }),
  // 予約されたテストメール。次のスケジュール実行（15 分ごと）で、お知らせと同じ経路で送る。
  // 予約がなければ NULL。送る前に NULL に戻して、二重に送らないようにする
  testRequestedAt: integer("test_requested_at", { mode: "timestamp" }),
  // オンにした日時。これより前のお知らせはメールで送らない
  createdAt: integer("created_at", { mode: "timestamp" })
    .notNull()
    .default(sql`(unixepoch())`),
});

export type EmailSubscription = typeof emailSubscriptions.$inferSelect;
export type NewEmailSubscription = typeof emailSubscriptions.$inferInsert;
