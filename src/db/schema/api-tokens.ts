import { sql } from "drizzle-orm";
import { index, integer, sqliteTable, text } from "drizzle-orm/sqlite-core";
import { accessPermissionColumns } from "./access-permission-columns";
import { users } from "./users";

/**
 * API（`/api/v2`）のトークン。トークンそのものは保存せず、そのハッシュ（SHA-256）を持つ
 * （`login_sessions`・`household_invitations` と同じ）ため、トークンを表示できるのは発行したときだけ。
 *
 * 発行したユーザーが参照できる家・猫をすべて読め、書き込みは `can_write` で許可したときだけできる
 */
export const apiTokens = sqliteTable(
  "api_tokens",
  {
    id: text("id")
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    userId: text("user_id")
      .notNull()
      .references(() => users.id),
    // ユーザーがトークンを見分けるための名前
    name: text("name").notNull(),
    tokenHash: text("token_hash").notNull().unique(),
    // この日時を過ぎたトークンは使えない。NULL は期限なし。期限が切れた行も、ユーザーが削除するまで残す
    expiresAt: integer("expires_at", { mode: "timestamp" }),
    // 書き込み（GraphQL の mutation）を許可しているか。発行した後から変えられる。NULL は、読む・書くの 2 つに分ける前に
    // 発行したもので、許可していなかったものまで読めるようにならないよう、`/api/v2` では使えない（#1126）
    canWrite: integer("can_write", { mode: "boolean" }),
    // 終了した前の版の API（`/api/v1`）で使っていた範囲。今は使わず、後のマイグレーションで消す
    ...accessPermissionColumns(),
    createdAt: integer("created_at", { mode: "timestamp" })
      .notNull()
      .default(sql`(unixepoch())`),
    updatedAt: integer("updated_at", { mode: "timestamp" })
      .notNull()
      .default(sql`(unixepoch())`),
  },
  (table) => [index("api_tokens_user_id_idx").on(table.userId)],
);

export type ApiToken = typeof apiTokens.$inferSelect;
export type NewApiToken = typeof apiTokens.$inferInsert;
