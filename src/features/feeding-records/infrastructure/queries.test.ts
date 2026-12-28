// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";
import { feedingRecordItems, feedingRecords, foodProducts } from "@/db/schema";
import { createTestDb, TEST_D1, type TestDb } from "@/db/testing/testDb";
import { insertHouseholds } from "@/features/graphql/testing/fixtures";
import { listFeedingRecordItemsByRecordIds } from "./queries";

vi.mock("@/db/client", () => import("@/db/testing/testDb"));

let db: TestDb;

beforeEach(async () => {
  ({ db } = await createTestDb());
  await insertHouseholds(db);
});

describe("listFeedingRecordItemsByRecordIds", () => {
  it("記録が多くても、明細を D1 のバインドパラメーターの上限内で、並び順のとおりに読む", async () => {
    await db.insert(foodProducts).values(
      ["dry", "wet"].map((id) => ({
        id,
        householdId: "house-1",
        name: id,
        kcalPer100g: 380,
        packageAmountG: 500,
        nutritionType: "complete" as const,
        textureType: "dry" as const,
      })),
    );
    const ids = Array.from({ length: 250 }, (_, index) => `meal-${index}`);
    for (let index = 0; index < ids.length; index += 10) {
      const rows = ids.slice(index, index + 10);
      await db.insert(feedingRecords).values(
        rows.map((id) => ({
          id,
          catId: "cat-1",
          occurredAt: new Date("2026-01-01T08:00:00Z"),
        })),
      );
      // 明細の並び順を確かめるため、sortOrder と挿入順を逆にする
      await db.insert(feedingRecordItems).values(
        rows.flatMap((feedingRecordId) => [
          { feedingRecordId, foodProductId: "wet", sortOrder: 1 },
          { feedingRecordId, foodProductId: "dry", sortOrder: 0 },
        ]),
      );
    }

    // 上限を超えたクエリは、テスト用の DB が D1 と同じく失敗させる
    const items = await listFeedingRecordItemsByRecordIds(ids, TEST_D1);

    expect(items.size).toBe(250);
    for (const id of ids) {
      expect(items.get(id)?.map((item) => item.foodProductName)).toEqual([
        "dry",
        "wet",
      ]);
    }
  });
});
