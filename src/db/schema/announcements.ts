import { sql } from "drizzle-orm";
import { integer, sqliteTable, text } from "drizzle-orm/sqlite-core";

/**
 * 運営からのお知らせ（#806）。規約の変更・新機能・メンテナンスの予告などを、管理画面（`packages/admin`）から
 * すべてのユーザーに送る。送るときに、ユーザーごとの通知（`notifications.user_id`、`announcement`）を同じ batch で
 * 作り、通知から詳細のページ（`/announcements/{ID}`）を開く。
 *
 * 行があるお知らせはすべて送ったもので、下書きは持たない。送った後に変えたり消したりする操作もない
 */
export const announcements = sqliteTable("announcements", {
  // 管理画面のフォームが決める UUID。同じお知らせを送り直しても 1 回だけ送るため
  id: text("id")
    .primaryKey()
    .$defaultFn(() => crypto.randomUUID()),
  title: text("title").notNull(),
  // プレーンテキスト。改行はそのまま表示し、URL はリンクにする
  body: text("body").notNull(),
  // 通知センターに加えて、プッシュ通知・メールでも送るか。受け取るかは、ユーザーの通知設定が優先する
  sendsPush: integer("sends_push", { mode: "boolean" }).notNull(),
  sendsEmail: integer("sends_email", { mode: "boolean" }).notNull(),
  // 送った日時
  createdAt: integer("created_at", { mode: "timestamp" })
    .notNull()
    .default(sql`(unixepoch())`),
});

export type Announcement = typeof announcements.$inferSelect;
export type NewAnnouncement = typeof announcements.$inferInsert;
