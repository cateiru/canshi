// @vitest-environment node

import { drizzle } from "drizzle-orm/sql-js";
import { migrate } from "drizzle-orm/sql-js/migrator";
import initSqlJs from "sql.js";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { getDb } from "@/db/client";
import { calendarFeeds, users } from "@/db/schema";
import { TEST_D1 } from "@/db/testing/testDb";
import { createCalendarFeedRepository } from "./calendarFeedRepository";
import { findCalendarFeedByTokenHash, getCalendarFeedForUser } from "./queries";

let db: ReturnType<typeof getDb>;
vi.mock("@/db/client", () => ({
  getDb: () => db,
}));

beforeEach(async () => {
  const SQL = await initSqlJs();
  const raw = drizzle(new SQL.Database());
  await migrate(raw, { migrationsFolder: "./drizzle" });
  db = raw as unknown as ReturnType<typeof getDb>;
  await db.insert(users).values([
    { id: "user-1", name: "ユーザー1" },
    { id: "user-2", name: "ユーザー2" },
  ]);
});

describe("calendarFeedRepository と購読 URL の読み取り", () => {
  it("発行すると、ハッシュで見つかる", async () => {
    const repository = createCalendarFeedRepository(TEST_D1);
    await repository.upsert(
      "user-1",
      "hash-1",
      new Date("2026-12-01T00:00:00Z"),
    );
    expect(await findCalendarFeedByTokenHash("hash-1", TEST_D1)).toEqual({
      id: expect.any(String),
      userId: "user-1",
    });
    expect(await getCalendarFeedForUser("user-1", TEST_D1)).toEqual({
      id: expect.any(String),
      lastAccessedAt: null,
      createdAt: new Date("2026-12-01T00:00:00Z"),
      updatedAt: new Date("2026-12-01T00:00:00Z"),
    });
    expect(await getCalendarFeedForUser("user-2", TEST_D1)).toBeNull();
  });

  it("作り直すと、前のハッシュでは見つからず、読んだ日時も消える", async () => {
    const repository = createCalendarFeedRepository(TEST_D1);
    await repository.upsert(
      "user-1",
      "hash-1",
      new Date("2026-12-01T00:00:00Z"),
    );
    await repository.recordAccess(
      "hash-1",
      new Date("2026-12-02T00:00:00Z"),
      3600,
    );
    await repository.upsert(
      "user-1",
      "hash-2",
      new Date("2026-12-03T00:00:00Z"),
    );

    expect(await findCalendarFeedByTokenHash("hash-1", TEST_D1)).toBeNull();
    expect(await findCalendarFeedByTokenHash("hash-2", TEST_D1)).not.toBeNull();
    const feed = await getCalendarFeedForUser("user-1", TEST_D1);
    expect(feed?.lastAccessedAt).toBeNull();
    expect(feed?.createdAt).toEqual(new Date("2026-12-01T00:00:00Z"));
    expect(feed?.updatedAt).toEqual(new Date("2026-12-03T00:00:00Z"));
    expect(await db.select().from(calendarFeeds)).toHaveLength(1);
  });

  it("読んだ日時は、前回から間隔を空けたときだけ更新する", async () => {
    const repository = createCalendarFeedRepository(TEST_D1);
    await repository.upsert(
      "user-1",
      "hash-1",
      new Date("2026-12-01T00:00:00Z"),
    );
    await repository.recordAccess(
      "hash-1",
      new Date("2026-12-01T01:00:00Z"),
      3600,
    );
    await repository.recordAccess(
      "hash-1",
      new Date("2026-12-01T01:30:00Z"),
      3600,
    );
    expect(
      (await getCalendarFeedForUser("user-1", TEST_D1))?.lastAccessedAt,
    ).toEqual(new Date("2026-12-01T01:00:00Z"));
    await repository.recordAccess(
      "hash-1",
      new Date("2026-12-01T02:00:01Z"),
      3600,
    );
    expect(
      (await getCalendarFeedForUser("user-1", TEST_D1))?.lastAccessedAt,
    ).toEqual(new Date("2026-12-01T02:00:01Z"));
  });

  it("作り直す前のトークンで読んだ日時は記録しない", async () => {
    const repository = createCalendarFeedRepository(TEST_D1);
    await repository.upsert(
      "user-1",
      "hash-1",
      new Date("2026-12-01T00:00:00Z"),
    );
    await repository.upsert(
      "user-1",
      "hash-2",
      new Date("2026-12-01T00:10:00Z"),
    );
    await repository.recordAccess(
      "hash-1",
      new Date("2026-12-01T01:00:00Z"),
      3600,
    );
    expect(
      (await getCalendarFeedForUser("user-1", TEST_D1))?.lastAccessedAt,
    ).toBeNull();
  });

  it("削除すると見つからなくなる", async () => {
    const repository = createCalendarFeedRepository(TEST_D1);
    await repository.upsert(
      "user-1",
      "hash-1",
      new Date("2026-12-01T00:00:00Z"),
    );
    expect(await repository.remove("user-1")).toBe(true);
    expect(await repository.remove("user-1")).toBe(false);
    expect(await findCalendarFeedByTokenHash("hash-1", TEST_D1)).toBeNull();
  });
});
