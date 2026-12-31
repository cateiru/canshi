// @vitest-environment node
import { sql } from "drizzle-orm";
import { beforeEach, expect, it } from "vitest";
import { createTestDb, type TestDb } from "./testing/testDb";
import { unionAll } from "./unionAll";

let db: TestDb;

beforeEach(async () => {
  ({ db } = await createTestDb());
});

const selects = (count: number) =>
  Array.from({ length: count }, (_, index) => sql`SELECT ${index} AS value`);

it.each([1, 5, 6, 12, 26])(
  "%i 個の文を、D1 の上限に当たらずにつなげる",
  async (count) => {
    const rows = await db.all<{ value: number }>(unionAll(selects(count)));

    expect(rows.map(({ value }) => value)).toEqual(
      Array.from({ length: count }, (_, index) => index),
    );
  },
);

it("上限を超えてつなげた文は、テスト用の DB でも失敗する", async () => {
  const query = sql.join(selects(6), sql` UNION ALL `);

  await expect(async () => db.all(query)).rejects.toThrow("D1 の上限");
  // 入れ子の中も数える
  await expect(async () =>
    db.all(sql`SELECT * FROM (${query})`),
  ).rejects.toThrow("D1 の上限");
});
