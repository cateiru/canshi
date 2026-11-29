import { sql } from "drizzle-orm";
import { text } from "drizzle-orm/sqlite-core";

/**
 * 外部接続（AI との接続・API トークン）に許可した範囲の列（`AccessPermissions`、
 * `src/features/external-access/domain/permissionRules.ts`）。
 * `mcp_permissions`・`api_tokens` で同じ列を持つ。
 *
 * 読み取り・記録の書き込み（追加・編集）・家ごとの操作（ごはん商品・プリセット・家・猫など）・
 * 共通のごはん商品の操作のどれも、許可したものだけを持つ（許可リスト、#702）。後から作った家・
 * 登録した猫は、許可し直すまで読み取れない。家・猫は ID で持ち、外部キーにはしない。
 * 削除された家・猫の ID が残っても、どの猫にも当てはまらなくなるだけで害はない。
 */
export function accessPermissionColumns() {
  return {
    // 読み取りを許可した家の ID
    readableHouseholdIds: text("readable_household_ids", { mode: "json" })
      .$type<string[]>()
      .notNull()
      .default(sql`'[]'`),
    // 読み取りを許可した猫の ID。猫が今いる家の読み取りも許可しているときだけ、プロフィールと記念日を読み取れる
    readableCatIds: text("readable_cat_ids", { mode: "json" })
      .$type<string[]>()
      .notNull()
      .default(sql`'[]'`),
    // 猫の ID ごとに、読み取りを許可した記録の種類（`PERMISSION_RECORD_TYPES`）。猫を読み取れるときだけ読み取れる
    readableRecordTypes: text("readable_record_types", { mode: "json" })
      .$type<Record<string, string[]>>()
      .notNull()
      .default(sql`'{}'`),
    // 猫の ID ごとに、書き込み（追加・編集）を許可した記録の種類。読み取りも許可している
    // 種類だけが書き込める
    writableRecordTypes: text("writable_record_types", { mode: "json" })
      .$type<Record<string, string[]>>()
      .notNull()
      .default(sql`'{}'`),
    // 家の ID ごとに、許可した操作（`HOUSEHOLD_OPERATIONS`）
    householdOperations: text("household_operations", { mode: "json" })
      .$type<Record<string, string[]>>()
      .notNull()
      .default(sql`'{}'`),
    // 許可した共通のごはん商品の操作（`CATALOG_OPERATIONS`）。アプリ全体の権限が admin の
    // ユーザーだけが許可でき、admin でなくなったユーザーの接続・トークンでは、許可していても行えない
    catalogOperations: text("catalog_operations", { mode: "json" })
      .$type<string[]>()
      .notNull()
      .default(sql`'[]'`),
    // 以下の 3 列は、#702 より前に読み取りの範囲を外したもの（拒否）で持っていた列。`0074` で
    // 許可したもの（`readable_*`）へ移したため、アプリからは読み書きしない。`0074` を適用してから
    // デプロイが済むまでの間は前のバージョンが読み書きするため、デプロイが済んでから次のマイグレーションで削除する
    excludedHouseholdIds: text("excluded_household_ids", { mode: "json" })
      .$type<string[]>()
      .notNull()
      .default(sql`'[]'`),
    excludedCatIds: text("excluded_cat_ids", { mode: "json" })
      .$type<string[]>()
      .notNull()
      .default(sql`'[]'`),
    excludedRecordTypes: text("excluded_record_types", { mode: "json" })
      .$type<Record<string, string[]>>()
      .notNull()
      .default(sql`'{}'`),
  };
}
