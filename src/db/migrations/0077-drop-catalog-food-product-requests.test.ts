// @vitest-environment node
import fs from "node:fs";
import path from "node:path";
import initSqlJs, { type Database } from "sql.js";
import { describe, expect, it } from "vitest";

const MIGRATIONS_DIR = path.resolve("drizzle");
const TARGET_TAG = "0077_drop_catalog_food_product_requests";

type Journal = { entries: { tag: string }[] };

function runMigration(sqlite: Database, tag: string) {
  const sql = fs.readFileSync(path.join(MIGRATIONS_DIR, `${tag}.sql`), "utf8");
  for (const statement of sql.split("--> statement-breakpoint")) {
    if (statement.trim()) {
      sqlite.run(statement);
    }
  }
}

function selectColumn(sqlite: Database, sql: string) {
  const [result] = sqlite.exec(sql);
  return result ? result.values.map(([value]) => value) : [];
}

/** 対象のマイグレーションの直前まで適用し、`seed` を投入してから対象を適用する */
async function migrateWith(seed: string) {
  const SQL = await initSqlJs();
  const sqlite = new SQL.Database();
  const journal: Journal = JSON.parse(
    fs.readFileSync(path.join(MIGRATIONS_DIR, "meta/_journal.json"), "utf8"),
  );
  const targetIndex = journal.entries.findIndex(
    (entry) => entry.tag === TARGET_TAG,
  );
  for (const entry of journal.entries.slice(0, targetIndex)) {
    runMigration(sqlite, entry.tag);
  }

  sqlite.run(seed);

  // D1 と同じく外部キー制約を有効にし、マイグレーションを 1 つのトランザクションで適用する
  sqlite.run("PRAGMA foreign_keys = ON");
  sqlite.run("BEGIN");
  runMigration(sqlite, TARGET_TAG);
  sqlite.run("COMMIT");
  return sqlite;
}

// 未完了・完了のリクエストと、その完了の通知（Push の配信の記録つき）、ほかの種類の通知
const SEED = `
  INSERT INTO users (id, name) VALUES ('user-1', 'ユーザー1'), ('user-2', 'ユーザー2');
  INSERT INTO catalog_food_product_requests (id, user_id, search_query, label, completed_at)
    VALUES
      ('request-open', 'user-1', 'q=a', 'キーワード：a', NULL),
      ('request-done', 'user-2', 'q=b', 'キーワード：b', unixepoch());
  INSERT INTO inquiries (id, user_id, last_message_sender, last_message_at)
    VALUES ('inquiry-1', 'user-1', 'admin', unixepoch());
  INSERT INTO notifications (id, user_id, kind, reference_id, dedupe_key, title, body, url, due_at)
    VALUES
      ('notification-request', 'user-2', 'catalog_request_completed', 'request-done',
        'catalog_request_completed:request-done', '対応しました', '本文', '/food-products/search?q=b', unixepoch()),
      ('notification-inquiry', 'user-1', 'inquiry_replied', 'inquiry-1',
        'inquiry_replied:message-1', '返信がありました', '本文', '/contact/inquiry-1', unixepoch());
  INSERT INTO push_subscriptions (id, user_id, endpoint, p256dh, auth)
    VALUES ('subscription-1', 'user-2', 'https://push.example/1', 'key', 'auth');
  INSERT INTO push_deliveries (id, notification_id, subscription_id)
    VALUES
      ('delivery-request', 'notification-request', 'subscription-1'),
      ('delivery-inquiry', 'notification-inquiry', 'subscription-1');
`;

describe("0077_drop_catalog_food_product_requests", () => {
  it("リクエストのテーブルを、未完了のリクエストも含めて削除する", async () => {
    const sqlite = await migrateWith(SEED);

    expect(
      selectColumn(
        sqlite,
        "SELECT name FROM sqlite_master WHERE name LIKE 'catalog_food_product_requests%'",
      ),
    ).toEqual([]);
  });

  it("リクエストの完了の通知と、その Push の配信の記録だけを削除する", async () => {
    const sqlite = await migrateWith(SEED);

    expect(selectColumn(sqlite, "SELECT id FROM notifications")).toEqual([
      "notification-inquiry",
    ]);
    expect(selectColumn(sqlite, "SELECT id FROM push_deliveries")).toEqual([
      "delivery-inquiry",
    ]);
  });
});
