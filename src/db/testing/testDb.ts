import { drizzle } from "drizzle-orm/sql-js";
import { migrate } from "drizzle-orm/sql-js/migrator";
import initSqlJs, { type Database } from "sql.js";
import { D1_MAX_BOUND_PARAMETERS, D1_MAX_COMPOUND_SELECTS } from "@/db/batch";
import type { getDb as getRealDb } from "@/db/client";

/*
 * テスト用の D1 の代わり。sql.js（メモリー上の SQLite）に、本番と同じマイグレーションを適用して使う。
 *
 *   vi.mock("@/db/client", () => import("@/db/testing/testDb"));
 *   beforeEach(async () => {
 *     ({ db, queries } = await createTestDb());
 *   });
 */

export type TestDb = ReturnType<typeof getRealDb>;

/** D1 を引数で受け取る処理に渡すもの。中身は使わず、`getDb` の代わりが、最後に作った DB を返す */
export const TEST_D1 = {} as D1Database;

let current: TestDb | undefined;

/** `@/db/client` の `getDb` の代わり。最後に作った DB を返す */
export function getDb(_d1: D1Database): TestDb {
  if (!current) {
    throw new Error("createTestDb で DB を作ってください");
  }
  return current;
}

/** マイグレーションを適用した DB のファイル。適用に時間がかかるため、テストのファイルごとに 1 回だけ作る */
let migrated: Promise<Uint8Array> | undefined;

async function createMigratedFile(): Promise<Uint8Array> {
  const SQL = await initSqlJs();
  const sqlite = new SQL.Database();
  await migrate(drizzle(sqlite), { migrationsFolder: "./drizzle" });
  return sqlite.export();
}

/**
 * D1 の batch の結果は、列の名前をキーにしたオブジェクトで返る。名前の同じ列があると、片方が消えて後ろの値が
 * 1 つずつずれる（エラーにはならない）ため、テストで気づけるように失敗させる
 */
function assertUniqueColumnNames(sqlite: Database, statement: object): void {
  // 途中で失敗させるテストは、クエリの代わりに Promise を並べる
  if (!("toSQL" in statement)) {
    return;
  }
  const { sql } = (statement as { toSQL: () => { sql: string } }).toSQL();
  const prepared = sqlite.prepare(sql);
  const names = prepared.getColumnNames();
  prepared.free();
  if (new Set(names).size < names.length) {
    throw new Error(
      `batch で読む列の名前が重なっています（${names.join(", ")}）。片方に別名を付けてください: ${sql}`,
    );
  }
}

/** `UNION` などでつなげた SELECT の数。かっこの中は分けて数え、いちばん多いものを返す */
function countCompoundSelects(query: string): number {
  const counts = [1];
  let max = 1;
  // 引用符で囲んだ名前・文字列の中は読み飛ばす
  for (const [token] of query.matchAll(
    /"[^"]*"|'[^']*'|[()]|\b(?:union|intersect|except)\b/gi,
  )) {
    if (token === "(") {
      counts.push(1);
    } else if (token === ")") {
      counts.pop();
    } else if (/^\w/.test(token)) {
      counts[counts.length - 1] += 1;
      max = Math.max(max, counts[counts.length - 1]);
    }
  }
  return max;
}

/** 空の DB を作り、`getDb` が返すものにする。`queries` には、実行した SQL を順に足していく */
export async function createTestDb(): Promise<{
  db: TestDb;
  queries: string[];
}> {
  migrated ??= createMigratedFile();
  const SQL = await initSqlJs();
  const sqlite = new SQL.Database(await migrated);
  // D1 と同じく、外部キーの制約を効かせる
  sqlite.run("PRAGMA foreign_keys = ON");
  const queries: string[] = [];
  const base = drizzle(sqlite, {
    logger: {
      logQuery: (query, params) => {
        // D1 と同じく、1 つの文のバインドパラメーターが上限を超えたら失敗させる（SQLite の上限はもっと大きい）
        if (params.length > D1_MAX_BOUND_PARAMETERS) {
          throw new Error(
            `バインドパラメーターが D1 の上限を超えています（${params.length} 個）: ${query}`,
          );
        }
        const selectCount = countCompoundSelects(query);
        if (selectCount > D1_MAX_COMPOUND_SELECTS) {
          throw new Error(
            `UNION などでつなげた SELECT が D1 の上限を超えています（${selectCount} 個）: ${query}`,
          );
        }
        queries.push(query);
      },
    },
  });
  // sql.js のドライバーには batch がないため、順に実行し、途中で失敗したら D1 と同じく全部を取り消す
  current = Object.assign(base, {
    batch: async (statements: PromiseLike<unknown>[]) => {
      sqlite.run("SAVEPOINT batch");
      try {
        const results: unknown[] = [];
        for (const statement of statements) {
          assertUniqueColumnNames(sqlite, statement);
          results.push(await statement);
        }
        sqlite.run("RELEASE batch");
        return results;
      } catch (error) {
        sqlite.run("ROLLBACK TO batch; RELEASE batch");
        throw error;
      }
    },
  }) as unknown as TestDb;
  return { db: current, queries };
}
