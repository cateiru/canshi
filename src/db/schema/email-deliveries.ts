import { sql } from "drizzle-orm";
import {
  index,
  integer,
  primaryKey,
  sqliteTable,
  text,
} from "drizzle-orm/sqlite-core";
import { notifications } from "./notifications";
import { users } from "./users";

/**
 * 通知 × ユーザーのメールの送信（#717）。行がある＝その通知はそのユーザーへ送った（送るところ）で、
 * もう送らないという意味で使う。スケジュール実行が重なっても二重に送らないよう、行は送る前に作り、
 * 送れなかったときに消す（`src/features/email-notifications/application/sendEmails.ts`）。
 *
 * 1 通にまとめた通知の行は、1 つの文で作るため `created_at` が同じになる。通知・ユーザーを消したら
 * 一緒に消し、通知を延期したときも消して、期日が来たら送り直す
 */
export const emailDeliveries = sqliteTable(
  "email_deliveries",
  {
    notificationId: text("notification_id")
      .notNull()
      .references(() => notifications.id, { onDelete: "cascade" }),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    createdAt: integer("created_at", { mode: "timestamp" })
      .notNull()
      .default(sql`(unixepoch())`),
  },
  (table) => [
    primaryKey({ columns: [table.notificationId, table.userId] }),
    // 直近 1 日に送った数を数えるため
    index("email_deliveries_created_at_idx").on(table.createdAt),
  ],
);

export type EmailDelivery = typeof emailDeliveries.$inferSelect;
export type NewEmailDelivery = typeof emailDeliveries.$inferInsert;
