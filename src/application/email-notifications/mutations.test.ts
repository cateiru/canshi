// @vitest-environment node

import { eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/sql-js";
import { migrate } from "drizzle-orm/sql-js/migrator";
import initSqlJs from "sql.js";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { getDb } from "@/db/client";
import { emailSubscriptions, users } from "@/db/schema";
import { TEST_D1 } from "@/db/testing/testDb";

// sql.js は D1 と同じ SQLite 方言のテスト用スタブ
let db: ReturnType<typeof getDb>;
vi.mock("@/db/client", () => ({
  getDb: () => db,
}));

const { requestTestEmail, setEmailNotificationEnabled } = await import(
  "./mutations"
);
const { isSubscribedToEmail } = await import(
  "@/infrastructure/email-notifications/queries"
);

const NOW = new Date("2026-12-20T09:00:00Z");

beforeAll(async () => {
  const SQL = await initSqlJs();
  const raw = drizzle(new SQL.Database());
  await migrate(raw, { migrationsFolder: "./drizzle" });
  db = raw as unknown as ReturnType<typeof getDb>;
  await db.insert(users).values([
    { id: "user-1", name: "わたし" },
    { id: "user-2", name: "別の人" },
  ]);
});

beforeEach(async () => {
  await db.delete(emailSubscriptions);
});

describe("setEmailNotificationEnabled", () => {
  it("オン・オフを、ほかのユーザーに影響せずに変える", async () => {
    await setEmailNotificationEnabled("user-1", true, TEST_D1);
    await setEmailNotificationEnabled("user-2", true, TEST_D1);
    expect(await isSubscribedToEmail("user-1", TEST_D1)).toBe(true);

    await setEmailNotificationEnabled("user-1", false, TEST_D1);

    expect(await isSubscribedToEmail("user-1", TEST_D1)).toBe(false);
    expect(await isSubscribedToEmail("user-2", TEST_D1)).toBe(true);
  });

  it("すでにオンなら、始めた日時とテストメールの予約を変えない", async () => {
    const createdAt = new Date("2026-12-01T00:00:00Z");
    await db
      .insert(emailSubscriptions)
      .values({ userId: "user-1", createdAt, testRequestedAt: NOW });

    await setEmailNotificationEnabled("user-1", true, TEST_D1);

    expect(await db.select().from(emailSubscriptions)).toEqual([
      { userId: "user-1", createdAt, testRequestedAt: NOW },
    ]);
  });
});

describe("requestTestEmail", () => {
  it("メールで受け取っているユーザーだけが予約できる", async () => {
    await setEmailNotificationEnabled("user-1", true, TEST_D1);

    expect(await requestTestEmail("user-1", NOW, TEST_D1)).toEqual({
      outcome: "requested",
    });
    expect(await requestTestEmail("user-2", NOW, TEST_D1)).toEqual({
      outcome: "not-subscribed",
    });

    const [row] = await db
      .select()
      .from(emailSubscriptions)
      .where(eq(emailSubscriptions.userId, "user-1"));
    expect(row.testRequestedAt).toEqual(NOW);
  });
});
