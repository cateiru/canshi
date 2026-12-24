// @vitest-environment node
import { drizzle } from "drizzle-orm/sql-js";
import { migrate } from "drizzle-orm/sql-js/migrator";
import initSqlJs from "sql.js";
import { beforeEach, describe, expect, it } from "vitest";
import { D1_MAX_BOUND_PARAMETERS } from "./batch";
import type { getDb } from "./client";
import { selectRecordPages } from "./recordPages";
import { cats, waterRecords } from "./schema";

type Db = ReturnType<typeof getDb>;

let db: Db;
let queries: { sql: string; params: unknown[] }[];

beforeEach(async () => {
  const SQL = await initSqlJs();
  queries = [];
  db = drizzle(new SQL.Database(), {
    logger: {
      logQuery: (sql, params) => {
        queries.push({ sql, params });
        if (params.length > D1_MAX_BOUND_PARAMETERS) {
          throw new Error("too many SQL variables");
        }
      },
    },
  }) as unknown as Db;
  await migrate(db as unknown as ReturnType<typeof drizzle>, {
    migrationsFolder: "./drizzle",
  });
});

const record = (
  catId: string,
  id: string,
  day: number,
  deletedAt: Date | null = null,
) => ({
  id,
  catId,
  occurredAt: new Date(Date.UTC(2026, 11, day, 8)),
  measurementMethod: "scale" as const,
  suppliedAmountMl: 100,
  deletedAt,
});

const ids = (page: { items: { id: string }[] } | undefined) =>
  page?.items.map(({ id }) => id);

describe("selectRecordPages", () => {
  it("猫ごとに、新しい順の同じページを 1 つの文で読む", async () => {
    await db.insert(cats).values([
      { id: "many", name: "たま", sex: "female" },
      { id: "few", name: "くろ", sex: "male" },
      { id: "none", name: "しろ", sex: "male" },
    ]);
    await db
      .insert(waterRecords)
      .values([
        record("many", "m1", 1),
        record("many", "m2", 2),
        record("many", "m3", 3),
        record("many", "deleted", 4, new Date()),
        record("many", "m5", 5),
        record("few", "f1", 1),
      ]);
    queries.length = 0;

    const pages = await selectRecordPages(
      db,
      waterRecords,
      ["many", "few", "none", "many"],
      { page: 2, pageSize: 2 },
    );

    expect(queries).toHaveLength(1);
    expect(pages.size).toBe(3);
    expect(ids(pages.get("many"))).toEqual(["m2", "m1"]);
    expect(pages.get("many")).toMatchObject({
      page: 2,
      totalPages: 2,
      totalCount: 4,
    });
    // 最後のページより後は、画面の一覧（paginate）と同じく最後のページにする
    expect(ids(pages.get("few"))).toEqual(["f1"]);
    expect(pages.get("few")).toMatchObject({
      page: 1,
      totalPages: 1,
      totalCount: 1,
    });
    expect(pages.get("none")).toEqual({
      items: [],
      page: 1,
      totalPages: 1,
      totalCount: 0,
    });
  });

  it("行の値を、テーブルの型（日時・真偽値）に直して返す", async () => {
    await db.insert(cats).values({ id: "cat", name: "たま", sex: "female" });
    await db
      .insert(waterRecords)
      .values({ ...record("cat", "r1", 1), hasSpill: true });

    const pages = await selectRecordPages(db, waterRecords, ["cat"], {
      page: 1,
      pageSize: 10,
    });

    const [expected] = await db.select().from(waterRecords);
    expect(pages.get("cat")?.items).toEqual([expected]);
    expect(expected.occurredAt).toBeInstanceOf(Date);
  });

  it("同じ日時の記録が並んでも、ページをまたいで重ならず、抜けもない", async () => {
    await db.insert(cats).values({ id: "cat", name: "たま", sex: "female" });
    await db
      .insert(waterRecords)
      .values(["z", "a", "m", "b", "y"].map((id) => record("cat", id, 1)));

    const read: (string[] | undefined)[] = [];
    for (const page of [1, 2, 3]) {
      const pages = await selectRecordPages(db, waterRecords, ["cat"], {
        page,
        pageSize: 2,
      });
      read.push(ids(pages.get("cat")));
    }

    expect(read).toEqual([["y", "b"], ["m", "a"], ["z"]]);
  });

  it("猫が多いときは、D1 のバインドの上限に収まるよう分ける", async () => {
    const catIds = Array.from({ length: 150 }, (_, index) => `cat-${index}`);
    for (const id of catIds) {
      await db.insert(cats).values({ id, name: id, sex: "female" });
      await db.insert(waterRecords).values(record(id, `r-${id}`, 1));
    }
    queries.length = 0;

    const pages = await selectRecordPages(db, waterRecords, catIds, {
      page: 1,
      pageSize: 50,
    });

    expect(queries).toHaveLength(2);
    expect(pages.size).toBe(150);
    expect(ids(pages.get("cat-149"))).toEqual(["r-cat-149"]);
  });
});
