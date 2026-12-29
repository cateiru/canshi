// @vitest-environment node

import { drizzle } from "drizzle-orm/sql-js";
import { migrate } from "drizzle-orm/sql-js/migrator";
import initSqlJs from "sql.js";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { getDb } from "@/db/client";
import {
  cats,
  cleaningRecords,
  cleaningTargets,
  hospitalVisits,
  householdMembers,
  households,
  medications,
  users,
} from "@/db/schema";
import { TEST_D1 } from "@/db/testing/testDb";
import { listCalendarFeedSources } from "./queries";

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
  await db.insert(households).values([
    { id: "home-1", name: "家1" },
    { id: "home-2", name: "家2" },
    { id: "home-3", name: "よその家" },
  ]);
  await db.insert(householdMembers).values([
    { householdId: "home-1", userId: "user-1", role: "owner" },
    { householdId: "home-2", userId: "user-1", role: "member" },
    { householdId: "home-3", userId: "user-2", role: "owner" },
  ]);
  await db.insert(cats).values([
    { id: "tama", name: "たま", sex: "female", householdId: "home-1" },
    { id: "sora", name: "そら", sex: "male", householdId: "home-2" },
    {
      id: "hana",
      name: "はな",
      sex: "female",
      householdId: "home-1",
      memorialDate: "2026-07-10",
    },
    { id: "other", name: "よそのねこ", sex: "male", householdId: "home-3" },
  ]);
});

describe("listCalendarFeedSources", () => {
  beforeEach(async () => {
    await db.insert(cleaningTargets).values([
      { id: "tama-sand", catId: "tama", name: "猫砂", frequencyValue: 7 },
      {
        id: "tama-inactive",
        catId: "tama",
        name: "給水器",
        frequencyValue: 3,
        isActive: false,
      },
      { id: "sora-sheet", catId: "sora", name: "シート", frequencyValue: 1 },
      { id: "other-sand", catId: "other", name: "猫砂", frequencyValue: 7 },
    ]);
    await db.insert(cleaningRecords).values([
      {
        cleaningTargetId: "tama-sand",
        catId: "tama",
        performedAt: new Date("2026-11-20T10:00:00Z"),
      },
      {
        cleaningTargetId: "tama-sand",
        catId: "tama",
        performedAt: new Date("2026-11-27T10:00:00Z"),
      },
      // 削除した記録は前回の実施に数えない
      {
        cleaningTargetId: "tama-sand",
        catId: "tama",
        performedAt: new Date("2026-11-30T10:00:00Z"),
        deletedAt: new Date("2026-11-30T11:00:00Z"),
      },
    ]);
    await db.insert(hospitalVisits).values([
      {
        id: "visit-next",
        catId: "tama",
        visitedAt: new Date("2026-11-01T10:00:00Z"),
        reason: "健康診断",
        nextVisitAt: new Date("2026-12-10T10:30:00Z"),
      },
      {
        id: "visit-none",
        catId: "tama",
        visitedAt: new Date("2026-10-01T10:00:00Z"),
        reason: "ワクチン",
      },
      {
        id: "visit-deleted",
        catId: "tama",
        visitedAt: new Date("2026-10-01T10:00:00Z"),
        reason: "ワクチン",
        nextVisitAt: new Date("2026-12-20T10:30:00Z"),
        deletedAt: new Date("2026-10-02T00:00:00Z"),
      },
      {
        id: "visit-memorial",
        catId: "hana",
        visitedAt: new Date("2026-06-01T10:00:00Z"),
        reason: "通院",
        nextVisitAt: new Date("2026-12-20T10:30:00Z"),
      },
      {
        id: "visit-other",
        catId: "other",
        visitedAt: new Date("2026-11-01T10:00:00Z"),
        reason: "健康診断",
        nextVisitAt: new Date("2026-12-10T10:30:00Z"),
      },
    ]);
    await db.insert(medications).values([
      {
        id: "med-1",
        catId: "sora",
        name: "抗生剤",
        doseAmount: "1錠",
        dosesPerDay: 2,
        startDate: "2026-12-01",
        endDate: "2026-12-07",
      },
      {
        id: "med-deleted",
        catId: "sora",
        name: "目薬",
        doseAmount: "1滴",
        dosesPerDay: 2,
        startDate: "2026-12-01",
        endDate: "2026-12-07",
        deletedAt: new Date("2026-12-02T00:00:00Z"),
      },
    ]);
  });

  it("所属するすべての家の、メモリーへ移していないねこの予定の元を読む", async () => {
    const result = await listCalendarFeedSources("user-1", TEST_D1);
    expect(result.cats.map((cat) => cat.id).sort()).toEqual(["sora", "tama"]);
    expect(result.cleaningTargets).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          id: "tama-sand",
          lastPerformedAt: new Date("2026-11-27T10:00:00Z"),
        }),
        expect.objectContaining({ id: "sora-sheet", lastPerformedAt: null }),
      ]),
    );
    expect(result.cleaningTargets).toHaveLength(2);
    // メモリーへ移したねこの分は読むが、予定にするときに除く（`buildCalendarFeedEvents`）
    expect(result.hospitalVisits).toEqual(
      expect.arrayContaining([
        { catId: "tama", nextVisitAt: new Date("2026-12-10T10:30:00Z") },
        { catId: "hana", nextVisitAt: new Date("2026-12-20T10:30:00Z") },
      ]),
    );
    expect(result.hospitalVisits).toHaveLength(2);
    expect(result.medications.map((medication) => medication.id)).toEqual([
      "med-1",
    ]);
  });

  it("ねこのいないユーザーは空にする", async () => {
    await db.insert(users).values({ id: "user-3", name: "ユーザー3" });
    expect(await listCalendarFeedSources("user-3", TEST_D1)).toEqual({
      cats: [],
      cleaningTargets: [],
      hospitalVisits: [],
      medications: [],
    });
  });
});
