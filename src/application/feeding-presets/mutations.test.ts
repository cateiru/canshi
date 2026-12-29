// @vitest-environment node
import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  feedingPresetItems,
  feedingPresets,
  foodProducts,
  householdMembers,
} from "@/db/schema";
import { createTestDb, TEST_D1, type TestDb } from "@/db/testing/testDb";
import { feedingPresetScreenFormSchema } from "@/domain/feeding-presets/schema";
import { insertHouseholds } from "@/features/graphql/testing/fixtures";
import {
  createFeedingPreset,
  deleteFeedingPreset,
  updateFeedingPreset,
} from "./mutations";

vi.mock("@/db/client", () => import("@/db/testing/testDb"));

// 登録・編集・削除そのものと、別の家のプリセット・商品を断ることは、presentation/graphql.test.ts で確かめる

let db: TestDb;

beforeEach(async () => {
  ({ db } = await createTestDb());
  await insertHouseholds(db);
  await db.insert(foodProducts).values(
    ["food", "kitten"].map((id) => ({
      id,
      householdId: "house-1",
      name: id,
      kcalPer100g: 380,
      packageAmountG: 500,
      nutritionType: "complete" as const,
      textureType: "dry" as const,
    })),
  );
  await db
    .insert(feedingPresets)
    .values({ id: "preset", householdId: "house-1", name: "朝" });
  await db.insert(feedingPresetItems).values({
    presetId: "preset",
    foodProductId: "food",
    givenAmountG: 20,
  });
});

const DATA = feedingPresetScreenFormSchema.parse({
  name: "改",
  mode: "strict",
  items: [
    { foodProductId: "food", givenAmountG: 50 },
    { foodProductId: "kitten", givenAmountG: 10 },
  ],
});

/** 保存できるかを確かめてから書き込むまでの間に、`change` が起きたことにする */
function beforeWrite(change: () => Promise<unknown>) {
  const batch = db.batch.bind(db);
  vi.spyOn(db, "batch").mockImplementationOnce(async (statements) => {
    await change();
    return batch(statements);
  });
}

async function expectUnchanged() {
  expect(await db.select().from(feedingPresets)).toMatchObject([
    { id: "preset", name: "朝" },
  ]);
  expect(await db.select().from(feedingPresetItems)).toMatchObject([
    { presetId: "preset", foodProductId: "food", givenAmountG: 20 },
  ]);
}

describe("確かめてから保存するまでの間に変わった場合", () => {
  it("商品が保管庫へ移されたら、明細を欠けさせずに断る", async () => {
    const archivedAt = new Date("2026-10-05");
    const setArchivedAt = (value: Date | null) =>
      db
        .update(foodProducts)
        .set({ archivedAt: value })
        .where(eq(foodProducts.id, "kitten"));
    const archived = {
      error:
        "選択された商品は保管庫にあります。保管庫から戻すか、別の商品を選んでください",
      field: "items",
    };

    beforeWrite(() => setArchivedAt(archivedAt));
    expect(
      await createFeedingPreset("user-1", "house-1", DATA, TEST_D1),
    ).toEqual(archived);
    await expectUnchanged();

    await setArchivedAt(null);
    beforeWrite(() => setArchivedAt(archivedAt));
    expect(
      await updateFeedingPreset("user-1", "preset", DATA, TEST_D1),
    ).toEqual(archived);
    await expectUnchanged();
  });

  it("家から外されたら、登録・更新・削除しない", async () => {
    const leave = () =>
      db.delete(householdMembers).where(eq(householdMembers.userId, "user-1"));
    const join = () =>
      db
        .insert(householdMembers)
        .values({ householdId: "house-1", userId: "user-1" });

    beforeWrite(leave);
    expect(
      await createFeedingPreset("user-1", "house-1", DATA, TEST_D1),
    ).toEqual({
      householdError: "所属している家を選択してください",
    });
    await join();
    beforeWrite(leave);
    expect(
      await updateFeedingPreset("user-1", "preset", DATA, TEST_D1),
    ).toEqual({
      error: "プリセットが見つかりませんでした",
    });
    await join();
    beforeWrite(leave);
    await deleteFeedingPreset("user-1", "preset", TEST_D1);

    await expectUnchanged();
  });
});
