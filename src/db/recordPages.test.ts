// @vitest-environment node
import { drizzle } from "drizzle-orm/sql-js";
import { migrate } from "drizzle-orm/sql-js/migrator";
import initSqlJs from "sql.js";
import { beforeEach, describe, expect, it } from "vitest";
import { D1_MAX_BOUND_PARAMETERS } from "./batch";
import type { getDb } from "./client";
import {
  countRecords,
  type RecordCursor,
  type RecordPageRequest,
  selectRecordPages,
} from "./recordPages";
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

const at = (id: string, day: number): RecordCursor => ({
  id,
  occurredAt: new Date(Date.UTC(2026, 11, day, 8)),
});

/** 1 匹分のページを、ID の並びにして読む */
async function readCat(request: RecordPageRequest) {
  const pages = await selectRecordPages(db, waterRecords, ["cat"], request);
  const page = pages.get("cat");
  return {
    ids: page?.items.map(({ id }) => id),
    previous: page?.hasPreviousPage,
    next: page?.hasNextPage,
  };
}

describe("selectRecordPages", () => {
  it("猫ごとに、新しい順の 1 ページを 1 つの文で読む", async () => {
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
        record("few", "f1", 1),
      ]);
    queries.length = 0;

    const pages = await selectRecordPages(
      db,
      waterRecords,
      ["many", "few", "none", "many"],
      { direction: "next", cursor: null, size: 2 },
    );

    expect(queries).toHaveLength(1);
    expect(
      [...pages].map(([catId, { items, ...page }]) => ({
        catId,
        ids: items.map(({ id }) => id),
        ...page,
      })),
    ).toEqual(
      expect.arrayContaining([
        {
          catId: "many",
          ids: ["m3", "m2"],
          hasPreviousPage: false,
          hasNextPage: true,
        },
        {
          catId: "few",
          ids: ["f1"],
          hasPreviousPage: false,
          hasNextPage: false,
        },
        {
          catId: "none",
          ids: [],
          hasPreviousPage: false,
          hasNextPage: false,
        },
      ]),
    );
    expect(pages.size).toBe(3);
  });

  it("行の値を、テーブルの型（日時・真偽値）に直して返す", async () => {
    await db.insert(cats).values({ id: "cat", name: "たま", sex: "female" });
    await db
      .insert(waterRecords)
      .values({ ...record("cat", "r1", 1), hasSpill: true });

    const pages = await selectRecordPages(db, waterRecords, ["cat"], {
      direction: "next",
      cursor: null,
      size: 10,
    });

    const [expected] = await db.select().from(waterRecords);
    expect(pages.get("cat")?.items).toEqual([expected]);
    expect(expected.occurredAt).toBeInstanceOf(Date);
  });

  it("カーソルの次と前を読み、どちらの向きでも新しい順に返す", async () => {
    await db.insert(cats).values({ id: "cat", name: "たま", sex: "female" });
    await db
      .insert(waterRecords)
      .values([1, 2, 3, 4, 5].map((day) => record("cat", `r${day}`, day)));

    expect(
      await readCat({ direction: "next", cursor: at("r4", 4), size: 2 }),
    ).toEqual({ ids: ["r3", "r2"], previous: true, next: true });
    expect(
      await readCat({ direction: "next", cursor: at("r3", 3), size: 2 }),
    ).toEqual({ ids: ["r2", "r1"], previous: true, next: false });
    expect(
      await readCat({ direction: "previous", cursor: at("r2", 2), size: 2 }),
    ).toEqual({ ids: ["r4", "r3"], previous: true, next: true });
    expect(
      await readCat({ direction: "previous", cursor: at("r3", 3), size: 2 }),
    ).toEqual({ ids: ["r5", "r4"], previous: false, next: true });
    expect(
      await readCat({ direction: "previous", cursor: null, size: 2 }),
    ).toEqual({ ids: ["r2", "r1"], previous: true, next: false });
  });

  it("同じ日時の記録が並んでも、ページをまたいで重ならず、抜けもない", async () => {
    await db.insert(cats).values({ id: "cat", name: "たま", sex: "female" });
    await db
      .insert(waterRecords)
      .values(["z", "a", "m", "b", "y"].map((id) => record("cat", id, 1)));

    expect(
      await readCat({ direction: "next", cursor: null, size: 2 }),
    ).toMatchObject({ ids: ["z", "y"], next: true });
    expect(
      await readCat({ direction: "next", cursor: at("y", 1), size: 2 }),
    ).toMatchObject({ ids: ["m", "b"], next: true });
    expect(
      await readCat({ direction: "next", cursor: at("b", 1), size: 2 }),
    ).toMatchObject({ ids: ["a"], next: false });
    expect(
      await readCat({ direction: "previous", cursor: at("m", 1), size: 2 }),
    ).toMatchObject({ ids: ["z", "y"], previous: false });
  });

  it("カーソルの記録が消えていても続きを読み、反対側に残っているかを正しく返す", async () => {
    await db.insert(cats).values({ id: "cat", name: "たま", sex: "female" });
    await db.insert(waterRecords).values([
      record("cat", "r1", 1),
      // 論理削除した記録と、物理削除した記録（行がない）の位置から読む
      record("cat", "deleted", 2, new Date()),
    ]);

    for (const cursor of [at("deleted", 2), at("gone", 3)]) {
      expect(await readCat({ direction: "next", cursor, size: 2 })).toEqual({
        ids: ["r1"],
        previous: false,
        next: false,
      });
      expect(await readCat({ direction: "previous", cursor, size: 2 })).toEqual(
        { ids: [], previous: false, next: true },
      );
    }
  });

  it("猫が多くても、D1 のバインドの上限に当たらず 1 つの文で読む", async () => {
    const catIds = Array.from({ length: 150 }, (_, index) => `cat-${index}`);
    for (const id of catIds) {
      await db.insert(cats).values({ id, name: id, sex: "female" });
      await db.insert(waterRecords).values(record(id, `r-${id}`, 1));
    }
    queries.length = 0;

    const pages = await selectRecordPages(db, waterRecords, catIds, {
      direction: "next",
      cursor: at("x", 2),
      size: 50,
    });

    expect(queries).toHaveLength(1);
    expect(pages.size).toBe(150);
    expect(pages.get("cat-149")?.items.map(({ id }) => id)).toEqual([
      "r-cat-149",
    ]);
  });
});

it("countRecords は、猫ごとの件数を 1 つの文で数え、削除した記録を除く", async () => {
  await db.insert(cats).values([
    { id: "cat", name: "たま", sex: "female" },
    { id: "none", name: "しろ", sex: "male" },
  ]);
  await db
    .insert(waterRecords)
    .values([
      record("cat", "r1", 1),
      record("cat", "r2", 2),
      record("cat", "deleted", 3, new Date()),
    ]);
  queries.length = 0;

  expect(await countRecords(db, waterRecords, ["cat", "none"])).toEqual(
    new Map([
      ["cat", 2],
      ["none", 0],
    ]),
  );
  expect(queries).toHaveLength(1);
});
