// @vitest-environment node

import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  feedingPresetItems,
  feedingPresets,
  feedingRecordItems,
  feedingRecords,
  foodProducts,
  householdMembers,
  mediaAssets,
} from "@/db/schema";
import { createTestDb, TEST_D1, type TestDb } from "@/db/testing/testDb";
import { insertHouseholds } from "@/features/graphql/testing/fixtures";
import type { MediaEnv } from "@/features/media/infrastructure/storage";
import {
  listArchivedFoodProductsForUser,
  listFoodProductUsedIn,
} from "../infrastructure/queries";
import {
  archiveFoodProduct,
  deleteFoodProduct,
  deleteFoodProductForUser,
} from "./mutations";

/** R2 の読み書きは差し替えているため、D1 だけを持つ */
const ENV = { DB: TEST_D1 } as MediaEnv;

vi.mock("@/db/client", () => import("@/db/testing/testDb"));
const deleteMediaAssetsByRecord = vi.hoisted(() => vi.fn());
vi.mock("@/features/media/infrastructure/storage", () => ({
  deleteMediaAssetsByRecord,
}));

// 登録・編集・保管庫への移動と、別の家の商品を断ることは、presentation/graphql.test.ts で確かめる

let db: TestDb;

beforeEach(async () => {
  deleteMediaAssetsByRecord.mockReset();
  ({ db } = await createTestDb());
  await insertHouseholds(db);
  await addProduct("food");
});

async function addProduct(id: string, archivedAt: Date | null = null) {
  await db.insert(foodProducts).values({
    id,
    householdId: "house-1",
    name: id,
    kcalPer100g: 380,
    packageAmountG: 500,
    nutritionType: "complete",
    textureType: "dry",
    archivedAt,
  });
}

/** 商品を使ったごはんの記録。明細の ID は `<記録>-<商品>` */
async function addFeeding(
  id: string,
  productIds: string[],
  deletedAt: Date | null = null,
) {
  await db.insert(feedingRecords).values({
    id,
    catId: "cat-1",
    occurredAt: new Date("2026-10-01T08:00:00Z"),
    deletedAt,
  });
  await db.insert(feedingRecordItems).values(
    productIds.map((foodProductId, sortOrder) => ({
      id: `${id}-${foodProductId}`,
      feedingRecordId: id,
      foodProductId,
      sortOrder,
    })),
  );
}

async function addPreset(productIds: string[]) {
  await db
    .insert(feedingPresets)
    .values({ id: "preset", householdId: "house-1", name: "朝" });
  await db.insert(feedingPresetItems).values(
    productIds.map((foodProductId, sortOrder) => ({
      presetId: "preset",
      foodProductId,
      sortOrder,
    })),
  );
}

async function findProduct(id: string) {
  const [product] = await db
    .select()
    .from(foodProducts)
    .where(eq(foodProducts.id, id));
  return product;
}

const listItemIds = async () =>
  (
    await db
      .select({ id: feedingRecordItems.id })
      .from(feedingRecordItems)
      .orderBy(feedingRecordItems.id)
  ).map(({ id }) => id);

describe("使われているごはん商品", () => {
  it("両方に使われている商品は、ごはん記録を先に返す。D1 のバインド上限を超える件数でも調べられる", async () => {
    await addProduct("both");
    await addFeeding("meal", ["both"]);
    await addPreset(["food", "both"]);
    const unknown = Array.from({ length: 150 }, (_, index) => `x-${index}`);

    expect(
      Object.fromEntries(
        await listFoodProductUsedIn([...unknown, "food", "both"], TEST_D1),
      ),
    ).toEqual({
      food: ["feedingPreset"],
      both: ["feedingRecord", "feedingPreset"],
    });
    // プリセットを消しても削除できないため、ごはん記録に使われていることを理由にする
    expect(await deleteFoodProduct("user-1", "both", ENV)).toEqual({
      status: "inUse",
      usage: "feedingRecord",
    });
    expect(deleteMediaAssetsByRecord).not.toHaveBeenCalled();
  });

  it("論理削除したごはん記録だけで使っている商品は、その明細ごと削除できる", async () => {
    await addProduct("other");
    await addFeeding("meal", ["other"]);
    await addFeeding("deleted", ["food", "other"], new Date("2026-10-03"));

    // 削除済みの記録の明細は「使っている」に数えない
    expect(
      Object.fromEntries(
        await listFoodProductUsedIn(["food", "other"], TEST_D1),
      ),
    ).toEqual({ other: ["feedingRecord"] });
    expect(await deleteFoodProduct("user-1", "food", ENV)).toEqual({
      status: "ok",
    });
    expect(await findProduct("food")).toBeUndefined();
    // 削除した商品の明細だけを消し、同じ記録のほかの明細は残す
    expect(await listItemIds()).toEqual(["deleted-other", "meal-other"]);
  });
});

describe("保管庫", () => {
  it("すでに保管庫にある商品をもう一度移しても、移した日時は変えない", async () => {
    const archivedAt = new Date("2026-10-05");
    await addProduct("stored", archivedAt);

    expect(await archiveFoodProduct("user-1", "stored", TEST_D1)).toBe("ok");
    expect((await findProduct("stored")).archivedAt).toEqual(archivedAt);
  });

  it("ごはん記録に使われていても移せるが、プリセットにも使われている商品は移さない", async () => {
    await addProduct("both");
    await addFeeding("meal", ["food", "both"]);
    await addPreset(["both"]);

    expect(await archiveFoodProduct("user-1", "food", TEST_D1)).toBe("ok");
    expect(await archiveFoodProduct("user-1", "both", TEST_D1)).toBe(
      "usedInPreset",
    );
    expect((await findProduct("both")).archivedAt).toBeNull();
  });

  it("移した新しい順に並べ、ほかの家の人には見せない", async () => {
    await addProduct("a", new Date("2026-10-02"));
    await addProduct("b", new Date("2026-10-03"));
    await addProduct("c", new Date("2026-10-01"));

    expect(
      (await listArchivedFoodProductsForUser("user-1", TEST_D1)).map(
        ({ id }) => id,
      ),
    ).toEqual(["b", "a", "c"]);
    expect(await listArchivedFoodProductsForUser("user-2", TEST_D1)).toEqual(
      [],
    );
  });

  it("確認の後に保管庫へ移された商品も削除せず、削除済みの記録の明細も残す", async () => {
    await addProduct("stored", new Date("2026-10-05"));
    await addFeeding("deleted", ["stored"], new Date("2026-10-03"));

    expect(await deleteFoodProduct("user-1", "stored", ENV)).toEqual({
      status: "archived",
    });
    expect(deleteMediaAssetsByRecord).not.toHaveBeenCalled();
    // 削除の文の中でも、保管庫にないことを確かめる
    expect(await deleteFoodProductForUser("user-1", "stored", TEST_D1)).toBe(
      "archived",
    );
    expect(await findProduct("stored")).toBeDefined();
    expect(await listItemIds()).toEqual(["deleted-stored"]);
  });
});

describe("削除の途中で変わった場合", () => {
  it("確認の後に家から外されたら、商品を残す", async () => {
    // 商品を確かめた後、削除の文の前に行う画像の削除のあいだに外されたものとする
    deleteMediaAssetsByRecord.mockImplementationOnce(async () => {
      await db
        .delete(householdMembers)
        .where(eq(householdMembers.userId, "user-1"));
    });

    expect(await deleteFoodProduct("user-1", "food", ENV)).toEqual({
      status: "notFound",
    });
    expect(await findProduct("food")).toBeDefined();
  });

  it("画像の削除に失敗したときは商品を残し、削除し直せる", async () => {
    await db.insert(mediaAssets).values({
      id: "image",
      recordType: "food_product",
      recordId: "food",
      objectKey: "image",
      mimeType: "image/webp",
    });
    deleteMediaAssetsByRecord.mockRejectedValueOnce(
      new Error("R2 の削除に失敗"),
    );

    await expect(deleteFoodProduct("user-1", "food", ENV)).rejects.toThrow(
      "R2 の削除に失敗",
    );
    expect(await findProduct("food")).toBeDefined();
    expect(await deleteFoodProduct("user-1", "food", ENV)).toEqual({
      status: "ok",
    });
    expect(await findProduct("food")).toBeUndefined();
  });
});
