// @vitest-environment node

import { drizzle } from "drizzle-orm/sql-js";
import { migrate } from "drizzle-orm/sql-js/migrator";
import initSqlJs from "sql.js";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { getDb } from "@/db/client";
import { users } from "@/db/schema";
import { TEST_D1 } from "@/db/testing/testDb";
import { hashCalendarFeedToken } from "@/domain/calendar-feeds/calendarFeed";
import {
  findCalendarFeedByTokenHash,
  getCalendarFeedForUser,
} from "@/infrastructure/calendar-feeds/queries";
import {
  deleteCalendarFeed,
  issueCalendarFeed,
  recordCalendarFeedAccess,
} from "./mutations";

let db: ReturnType<typeof getDb>;
vi.mock("@/db/client", () => ({
  getDb: () => db,
}));

beforeEach(async () => {
  const SQL = await initSqlJs();
  const sqlite = new SQL.Database();
  db = drizzle(sqlite) as unknown as ReturnType<typeof getDb>;
  await migrate(db as unknown as ReturnType<typeof drizzle>, {
    migrationsFolder: "./drizzle",
  });
  sqlite.run("PRAGMA foreign_keys = ON");
  await db.insert(users).values({ id: "user-1", name: "ユーザー1" });
});

describe("issueCalendarFeed", () => {
  it("トークンを返し、DB にはそのハッシュだけを保存する", async () => {
    const { token } = await issueCalendarFeed("user-1", TEST_D1);
    expect(await findCalendarFeedByTokenHash(token, TEST_D1)).toBeNull();
    expect(
      await findCalendarFeedByTokenHash(
        await hashCalendarFeedToken(token),
        TEST_D1,
      ),
    ).toEqual({ id: expect.any(String), userId: "user-1" });
  });

  it("もう一度発行すると作り直し、前のトークンは使えなくなる", async () => {
    const first = await issueCalendarFeed("user-1", TEST_D1);
    const second = await issueCalendarFeed("user-1", TEST_D1);
    expect(second.token).not.toBe(first.token);
    expect(
      await findCalendarFeedByTokenHash(
        await hashCalendarFeedToken(first.token),
        TEST_D1,
      ),
    ).toBeNull();
    expect(
      await findCalendarFeedByTokenHash(
        await hashCalendarFeedToken(second.token),
        TEST_D1,
      ),
    ).not.toBeNull();
  });
});

describe("deleteCalendarFeed", () => {
  it("削除するとトークンが使えなくなる。発行していなければ false", async () => {
    const { token } = await issueCalendarFeed("user-1", TEST_D1);
    expect(await deleteCalendarFeed("user-1", TEST_D1)).toBe(true);
    expect(
      await findCalendarFeedByTokenHash(
        await hashCalendarFeedToken(token),
        TEST_D1,
      ),
    ).toBeNull();
    expect(await deleteCalendarFeed("user-1", TEST_D1)).toBe(false);
  });
});

describe("recordCalendarFeedAccess", () => {
  it("読んだ日時を記録し、1 時間以内の読み取りでは更新しない", async () => {
    const { token } = await issueCalendarFeed("user-1", TEST_D1);
    const tokenHash = await hashCalendarFeedToken(token);
    const first = new Date("2026-12-04T00:00:00Z");
    await recordCalendarFeedAccess(tokenHash, first, TEST_D1);
    await recordCalendarFeedAccess(
      tokenHash,
      new Date("2026-12-04T00:59:00Z"),
      TEST_D1,
    );
    expect(
      (await getCalendarFeedForUser("user-1", TEST_D1))?.lastAccessedAt,
    ).toEqual(first);
  });
});
