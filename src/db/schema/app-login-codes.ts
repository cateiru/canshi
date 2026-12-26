import { sql } from "drizzle-orm";
import { index, integer, sqliteTable, text } from "drizzle-orm/sqlite-core";
import { users } from "./users";

/**
 * スマホアプリのログインで、端末のブラウザからアプリへ渡す 1 回限りのコード（#965）。
 * アプリはコードを `POST /api/app/login/token` でセッションのトークンと交換する
 * （`src/features/auth/application/appLogin.ts`）。
 *
 * コードそのものは保存せず、そのハッシュ（SHA-256）を持つ（`sessions` と同じ）。交換するときに行を消すため、
 * 2 回は使えない。使われないまま期限を過ぎた行は、次にコードを発行したときに消す
 */
export const appLoginCodes = sqliteTable(
  "app_login_codes",
  {
    codeHash: text("code_hash").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id),
    // PKCE の code_challenge（S256）。交換するときに、アプリが送る code_verifier と照らし合わせる
    codeChallenge: text("code_challenge").notNull(),
    // コードを渡した戻り先。交換するときに、同じ戻り先を送らせる
    redirectUri: text("redirect_uri").notNull(),
    // この日時を過ぎたコードは使えない
    expiresAt: integer("expires_at", { mode: "timestamp" }).notNull(),
    createdAt: integer("created_at", { mode: "timestamp" })
      .notNull()
      .default(sql`(unixepoch())`),
  },
  (table) => [index("app_login_codes_expires_at_idx").on(table.expiresAt)],
);

export type AppLoginCode = typeof appLoginCodes.$inferSelect;
export type NewAppLoginCode = typeof appLoginCodes.$inferInsert;
