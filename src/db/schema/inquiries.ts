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
 * お問い合わせの状態（#796）。`open` はやりとりを続けられる状態で、`resolved`（解決済み）・`closed`
 * （クローズ）は、お問い合わせたユーザーか運営が会話を終えた状態。終えたお問い合わせには、ユーザーも運営も
 * メッセージを送れない。終えたお問い合わせを `open` に戻す操作は持たない
 */
export const INQUIRY_STATUSES = ["open", "resolved", "closed"] as const;

export type InquiryStatus = (typeof INQUIRY_STATUSES)[number];

/** 会話を終えたお問い合わせの状態（解決済み・クローズ） */
export const INQUIRY_CLOSED_STATUSES = ["resolved", "closed"] as const;

export type InquiryClosedStatus = (typeof INQUIRY_CLOSED_STATUSES)[number];

/**
 * お問い合わせ（#689）。ログイン中のユーザーが運営に送る、1 つの話題の会話のまとまり。
 * メッセージは `inquiry_messages` に持ち、最初のメッセージがお問い合わせの内容になる。
 *
 * 最後のメッセージを送った側（`last_message_sender`）と日時（`last_message_at`）は、一覧で
 * 「返信待ち」（最後がユーザー）を見分け、新しい順に並べるため、メッセージを追加するときに同じ
 * batch で更新する（`src/features/inquiries/infrastructure/inquiryRepository.ts`）
 *
 * 状態（`status`）を解決済み・クローズにしたら、その日時（`closed_at`）と、終えた側（`closed_by`）を同じ
 * UPDATE で入れる。`open` のあいだはどちらも NULL で、終えた後はどちらも NULL でない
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
    status: text("status", { enum: INQUIRY_STATUSES })
      .notNull()
      .default("open"),
    // 解決済み・クローズにした日時。`open` のあいだは NULL
    closedAt: integer("closed_at", { mode: "timestamp" }),
    // 解決済み・クローズにした側（お問い合わせたユーザーか、管理画面の運営か）。`open` のあいだは NULL
    closedBy: text("closed_by", { enum: INQUIRY_MESSAGE_SENDERS }),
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
    // 管理画面の一覧で、やりとりを続けているお問い合わせを、返信待ち・返信済みごとに日時の順に並べるため
    index("inquiries_status_last_message_sender_last_message_at_idx").on(
      table.status,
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
