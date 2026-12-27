import { drizzle } from "drizzle-orm/sql-js";
import { migrate } from "drizzle-orm/sql-js/migrator";
import initSqlJs from "sql.js";
import { D1_MAX_BOUND_PARAMETERS } from "@/db/batch";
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
/** D1 を引数で渡すことを求める処理が、実行中の数 */
let requiringD1 = 0;

/** `@/db/client` の `getDb` の代わり。最後に作った DB を返す */
export function getDb(d1?: D1Database): TestDb {
  if (!current) {
    throw new Error("createTestDb で DB を作ってください");
  }
  if (requiringD1 > 0 && !d1) {
    throw new Error("D1 が引数で渡されていません（env.DB を渡してください）");
  }
  return current;
}

/**
 * `run` のあいだ、D1 を引数で渡さない読み書きを失敗させる。省略すると `getCloudflareContext()` から取るため、
 * Next.js の外で動かすとき（スマホアプリ向けの別の Worker など）に壊れる
 */
export async function requireD1Argument<Result>(
  run: () => Promise<Result>,
): Promise<Result> {
  requiringD1++;
  try {
    return await run();
  } finally {
    requiringD1--;
  }
}

/** マイグレーションを適用した DB のファイル。適用に時間がかかるため、テストのファイルごとに 1 回だけ作る */
let migrated: Promise<Uint8Array> | undefined;

async function createMigratedFile(): Promise<Uint8Array> {
  const SQL = await initSqlJs();
  const sqlite = new SQL.Database();
  await migrate(drizzle(sqlite), { migrationsFolder: "./drizzle" });
  return sqlite.export();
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
