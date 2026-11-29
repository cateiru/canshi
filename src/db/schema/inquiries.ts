import { sql } from "drizzle-orm";
import { index, integer, sqliteTable, text } from "drizzle-orm/sqlite-core";
import { users } from "./users";

/**
 * お問い合わせのメッセージを送った側。`user` はお問い合わせたユーザー、`admin` は管理画面
 * （`packages/admin`）から返信した運営。管理画面は Cloudflare Access で守り、アプリのユーザーでは
 * ないため、どの管理者が返信したかは残さない
 */
export const INQUIRY_MESSAGE_SENDERS = ["user", "admin"] as const;

export type InquiryMessageSender = (typeof INQUIRY_MESSAGE_SENDERS)[number];

/**
 * お問い合わせ（#689）。ログイン中のユーザーが運営に送る、1 つの話題の会話のまとまり。
 * メッセージは `inquiry_messages` に持ち、最初のメッセージがお問い合わせの内容になる。
 *
 * 最後のメッセージを送った側（`last_message_sender`）と日時（`last_message_at`）は、一覧で
 * 「返信待ち」（最後がユーザー）を見分け、新しい順に並べるため、メッセージを追加するときに同じ
 * batch で更新する（`src/features/inquiries/infrastructure/inquiryRepository.ts`）
 */
export const inquiries = sqliteTable(
  "inquiries",
  {
    id: text("id")
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    // お問い合わせたユーザー。返信の通知（`notifications.user_id`）の宛先にもなる
    userId: text("user_id")
      .notNull()
      .references(() => users.id),
    lastMessageSender: text("last_message_sender", {
      enum: INQUIRY_MESSAGE_SENDERS,
    }).notNull(),
    lastMessageAt: integer("last_message_at", { mode: "timestamp" }).notNull(),
    createdAt: integer("created_at", { mode: "timestamp" })
      .notNull()
      .default(sql`(unixepoch())`),
  },
  (table) => [
    // ユーザーのお問い合わせの一覧を、新しい順に読むため
    index("inquiries_user_id_last_message_at_idx").on(
      table.userId,
      table.lastMessageAt,
    ),
    // 管理画面の一覧で、返信待ち・返信済みごとに日時の順に並べるため
    index("inquiries_last_message_sender_last_message_at_idx").on(
      table.lastMessageSender,
      table.lastMessageAt,
    ),
  ],
);

/** お問い合わせのメッセージ。ユーザーの送ったものと、運営の返信を送った順に持つ */
export const inquiryMessages = sqliteTable(
  "inquiry_messages",
  {
    id: text("id")
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    inquiryId: text("inquiry_id")
      .notNull()
      .references(() => inquiries.id),
    sender: text("sender", { enum: INQUIRY_MESSAGE_SENDERS }).notNull(),
    body: text("body").notNull(),
    createdAt: integer("created_at", { mode: "timestamp" })
      .notNull()
      .default(sql`(unixepoch())`),
  },
  (table) => [
    // お問い合わせの会話を、送った順に読むため
    index("inquiry_messages_inquiry_id_created_at_idx").on(
      table.inquiryId,
      table.createdAt,
    ),
  ],
);

export type Inquiry = typeof inquiries.$inferSelect;
export type NewInquiry = typeof inquiries.$inferInsert;
export type InquiryMessage = typeof inquiryMessages.$inferSelect;
export type NewInquiryMessage = typeof inquiryMessages.$inferInsert;
