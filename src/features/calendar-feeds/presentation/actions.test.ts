// @vitest-environment node
import { drizzle } from "drizzle-orm/sql-js";
import { migrate } from "drizzle-orm/sql-js/migrator";
import initSqlJs from "sql.js";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { getDb } from "@/db/client";
import { calendarFeeds, users } from "@/db/schema";
import { hashCalendarFeedToken } from "../domain/calendarFeed";
import { deleteCalendarFeedAction, issueCalendarFeedAction } from "./actions";

let db: ReturnType<typeof getDb>;
vi.mock("@/db/client", () => ({
  getDb: () => db,
}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
const { requireUser } = vi.hoisted(() => ({ requireUser: vi.fn() }));
vi.mock("@/features/auth/presentation/session", () => ({ requireUser }));
const { isRateLimited } = vi.hoisted(() => ({ isRateLimited: vi.fn() }));
vi.mock("@/features/rate-limits/infrastructure/rateLimiter", () => ({
  isRateLimited,
}));

beforeEach(async () => {
  const SQL = await initSqlJs();
  db = drizzle(new SQL.Database()) as unknown as ReturnType<typeof getDb>;
  await migrate(db as unknown as ReturnType<typeof drizzle>, {
    migrationsFolder: "./drizzle",
  });
  await db.insert(users).values([
    { id: "user-1", name: "ユーザー1" },
    { id: "user-2", name: "ユーザー2" },
  ]);
  requireUser.mockResolvedValue({ id: "user-1" });
  isRateLimited.mockResolvedValue(false);
});

describe("issueCalendarFeedAction", () => {
  it("ログイン中のユーザーの購読 URL を発行し、トークンを返す", async () => {
    const result = await issueCalendarFeedAction();
    expect(result.token).toMatch(/^[A-Za-z0-9_-]{43}$/);
    const rows = await db.select().from(calendarFeeds);
    expect(rows).toEqual([
      expect.objectContaining({
        userId: "user-1",
        tokenHash: await hashCalendarFeedToken(result.token ?? ""),
      }),
    ]);
    expect(isRateLimited).toHaveBeenCalledWith("calendar-feed-issue", {
      userId: "user-1",
    });
  });

  it("短い時間に発行しすぎたら、発行せずにエラーを返す", async () => {
    isRateLimited.mockResolvedValue(true);
    const result = await issueCalendarFeedAction();
    expect(result.token).toBeUndefined();
    expect(result.formError).toContain("1 分ほど待って");
    expect(await db.select().from(calendarFeeds)).toEqual([]);
  });
});

describe("deleteCalendarFeedAction", () => {
  it("ログイン中のユーザーの購読 URL だけを削除する", async () => {
    await issueCalendarFeedAction();
    requireUser.mockResolvedValue({ id: "user-2" });
    await issueCalendarFeedAction();

    await deleteCalendarFeedAction();
    expect(
      (await db.select().from(calendarFeeds)).map((row) => row.userId),
    ).toEqual(["user-1"]);
  });
});
