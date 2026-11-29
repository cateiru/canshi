// @vitest-environment node
import fs from "node:fs";
import path from "node:path";
import initSqlJs, { type Database } from "sql.js";
import { describe, expect, it } from "vitest";
import { PERMISSION_RECORD_TYPES } from "@/features/external-access/domain/permissionRules";

const MIGRATIONS_DIR = path.resolve("drizzle");
const TARGET_TAG = "0074_permission_allowlist";

type Journal = { entries: { tag: string }[] };

function runMigration(sqlite: Database, tag: string) {
  const sql = fs.readFileSync(path.join(MIGRATIONS_DIR, `${tag}.sql`), "utf8");
  for (const statement of sql.split("--> statement-breakpoint")) {
    if (statement.trim()) {
      sqlite.run(statement);
    }
  }
}

function selectRows(sqlite: Database, sql: string) {
  const [result] = sqlite.exec(sql);
  if (!result) {
    return [];
  }
  return result.values.map((values) =>
    Object.fromEntries(
      result.columns.map((column, index) => [column, values[index]]),
    ),
  );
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

/** 行の範囲の列を、JSON を読んだ値で返す */
function readPermissions(sqlite: Database, sql: string) {
  return selectRows(sqlite, sql).map((row) => ({
    readableHouseholdIds: (
      JSON.parse(String(row.readable_household_ids)) as string[]
    ).toSorted(),
    readableCatIds: (
      JSON.parse(String(row.readable_cat_ids)) as string[]
    ).toSorted(),
    readableRecordTypes: JSON.parse(String(row.readable_record_types)),
    writableRecordTypes: JSON.parse(String(row.writable_record_types)),
  }));
}

const SEED = `
  INSERT INTO users (id, name) VALUES ('user-1', 'ユーザー1'), ('user-2', 'ユーザー2');
  INSERT INTO households (id, name)
    VALUES ('house-1', '家1'), ('house-2', '家2'), ('house-other', 'よその家');
  INSERT INTO household_members (household_id, user_id)
    VALUES ('house-1', 'user-1'), ('house-2', 'user-1'), ('house-other', 'user-2');
  INSERT INTO cats (id, household_id, name, sex)
    VALUES
      ('cat-1', 'house-1', 'たま', 'female'),
      ('cat-2', 'house-1', 'みけ', 'female'),
      ('cat-3', 'house-2', 'くろ', 'male'),
      ('cat-other', 'house-other', 'よその猫', 'male');
`;

/**
 * 読み取りの範囲を外したもの（excluded_*）から許可したもの（readable_*）へ移すマイグレーションで、
 * 適用した時点で読み取れていた範囲だけが、そのまま許可したものになることを確かめる
 */
describe(`${TARGET_TAG}（外部接続の読み取りの許可リスト）`, () => {
  it("AIとの接続・APIトークンの、外していない家・猫・記録の種類を許可したものとして移す", async () => {
    const sqlite = await migrateWith(`
      ${SEED}
      INSERT INTO mcp_permissions (user_id, client_id, excluded_household_ids, excluded_cat_ids, excluded_record_types, writable_record_types)
        VALUES
          ('user-1', 'client-excluded', '["house-2"]', '["cat-2","cat-3"]', '{"cat-1":["poop","expense"],"cat-2":["water"]}', '{"cat-1":["feeding"]}'),
          ('user-1', 'client-all', '[]', '[]', '{}', '{}');
      INSERT INTO api_tokens (id, user_id, name, token_hash, excluded_household_ids, excluded_cat_ids, excluded_record_types)
        VALUES ('token-1', 'user-1', 'トークン', 'hash-1', '[]', '["cat-1"]', '{"cat-3":["memo"]}');
    `);

    expect(
      readPermissions(
        sqlite,
        "SELECT * FROM mcp_permissions ORDER BY client_id",
      ),
    ).toEqual([
      {
        readableHouseholdIds: ["house-1", "house-2"],
        readableCatIds: ["cat-1", "cat-2", "cat-3"],
        readableRecordTypes: {
          "cat-1": PERMISSION_RECORD_TYPES,
          "cat-2": PERMISSION_RECORD_TYPES,
          "cat-3": PERMISSION_RECORD_TYPES,
        },
        writableRecordTypes: {},
      },
      {
        // 外した家（house-2）の猫は、猫を外していなくても移さない
        readableHouseholdIds: ["house-1"],
        readableCatIds: ["cat-1"],
        // 記録の種類は、定義の順に並べる
        readableRecordTypes: {
          "cat-1": PERMISSION_RECORD_TYPES.filter(
            (type) => type !== "poop" && type !== "expense",
          ),
        },
        // 書き込みの範囲は、もともと許可したものなので変えない
        writableRecordTypes: { "cat-1": ["feeding"] },
      },
    ]);
    expect(readPermissions(sqlite, "SELECT * FROM api_tokens")).toEqual([
      {
        readableHouseholdIds: ["house-1", "house-2"],
        readableCatIds: ["cat-2", "cat-3"],
        readableRecordTypes: {
          "cat-2": PERMISSION_RECORD_TYPES,
          "cat-3": PERMISSION_RECORD_TYPES.filter((type) => type !== "memo"),
        },
        writableRecordTypes: {},
      },
    ]);
  });

  it("所属していない家の猫は移さず、家に所属していないユーザーは何も許可しない", async () => {
    const sqlite = await migrateWith(`
      ${SEED}
      INSERT INTO users (id, name) VALUES ('user-3', 'ユーザー3');
      INSERT INTO mcp_permissions (user_id, client_id)
        VALUES ('user-2', 'client-1'), ('user-3', 'client-1');
    `);

    expect(
      readPermissions(sqlite, "SELECT * FROM mcp_permissions ORDER BY user_id"),
    ).toEqual([
      {
        readableHouseholdIds: ["house-other"],
        readableCatIds: ["cat-other"],
        readableRecordTypes: { "cat-other": PERMISSION_RECORD_TYPES },
        writableRecordTypes: {},
      },
      {
        readableHouseholdIds: [],
        readableCatIds: [],
        readableRecordTypes: {},
        writableRecordTypes: {},
      },
    ]);
  });
});
