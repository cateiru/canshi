import { sql } from "drizzle-orm";
import { index, integer, sqliteTable, text } from "drizzle-orm/sqlite-core";

/**
 * 送ったメール 1 通ごとの記録（#717）。1 日に送った数を数えるためだけに使い、24 時間を過ぎたら消す
 * （`src/features/email-notifications/domain/defaults.ts` の `MAX_EMAILS_PER_DAY`）。
 * テストメールも数え、通知の延期や削除で数が変わらないよう、`email_deliveries` とは別に持つ
 */
export const emailSends = sqliteTable(
  "email_sends",
  {
    id: text("id")
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    createdAt: integer("created_at", { mode: "timestamp" })
      .notNull()
      .default(sql`(unixepoch())`),
  },
  (table) => [index("email_sends_created_at_idx").on(table.createdAt)],
);

export type EmailSend = typeof emailSends.$inferSelect;
export type NewEmailSend = typeof emailSends.$inferInsert;
