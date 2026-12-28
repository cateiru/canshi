// @vitest-environment node

import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  catalogFoodProducts,
  foodProducts,
  mediaAssets,
  type User,
} from "@/db/schema";
import { createTestDb, type TestDb } from "@/db/testing/testDb";
import {
  errorCodeOf,
  executeGraphql,
} from "@/features/graphql/testing/executeGraphql";
import { insertHouseholds } from "@/features/graphql/testing/fixtures";
import { MediaUploadError } from "@/features/media/domain/uploadError";
import * as storage from "@/features/media/infrastructure/storage";
import { createFakeBucket } from "@/features/media/testing/fakeBucket";

vi.mock("@/db/client", () => import("@/db/testing/testDb"));

let db: TestDb;
let queries: string[];
let user: User;

const PRODUCT = {
  kcalPer100g: 80,
  packageAmountG: 14,
  packageUnit: "本",
  packageSizes: [
    { amountG: 14, unit: "本" },
    { amountG: 1500, unit: null },
  ],
  nutritionType: "general",
  textureType: "wet",
} as const;

beforeEach(async () => {
  vi.restoreAllMocks();
  ({ db, queries } = await createTestDb());
  ({ user } = await insertHouseholds(db));
  await db.insert(catalogFoodProducts).values([
    {
      ...PRODUCT,
      packageSizes: [...PRODUCT.packageSizes],
      id: "tuna",
      name: "まぐろ味",
      manufacturer: "メーカーA",
      searchKeywords: ["ちゅーる"],
      lifeStages: ["adult", "senior"],
    },
    {
      ...PRODUCT,
      packageSizes: [...PRODUCT.packageSizes],
      id: "dry",
      name: "かつお味",
      manufacturer: "メーカーB",
      textureType: "dry",
      targetBreed: "ペルシャ",
    },
  ]);
  await db.insert(mediaAssets).values({
    id: "tuna-image",
    recordType: "catalog_food_product",
    recordId: "tuna",
    objectKey: "tuna-image",
    mimeType: "image/webp",
  });
});

const execute = (query: string, variables?: Record<string, unknown>) =>
  executeGraphql(user, query, variables, {
    env: { MEDIA_BUCKET: createFakeBucket(["tuna-image"]).bucket },
  });

const SEARCH = `query ($filter: CatalogFoodProductFilter) {
  searchCatalogFoodProducts(filter: $filter) {
    hasMore
    items {
      id name manufacturer packageSizes { amountG unit } image { url }
      addedFoodProducts { id household { id } archivedAt }
    }
  }
}`;
const ADD = `mutation ($id: ID!, $input: AddCatalogFoodProductInput!) {
  addCatalogFoodProduct(id: $id, input: $input) {
    foodProduct { id name packageAmountG packageUnit household { id } }
    mediaError { code message }
  }
}`;
const TO_HOUSE_1 = {
  householdId: "house-1",
  packageAmountG: 14,
  packageUnit: "本",
};

describe("共通のごはん商品の検索", () => {
  it("条件に合う商品を、件数によらず同じ回数で読む", async () => {
    queries.length = 0;
    const { data, errors } = await execute(SEARCH);
    expect(errors).toBeUndefined();
    expect(data.searchCatalogFoodProducts).toEqual({
      hasMore: false,
      items: [
        {
          id: "tuna",
          name: "まぐろ味",
          manufacturer: "メーカーA",
          packageSizes: PRODUCT.packageSizes,
          image: { url: "/media/tuna-image" },
          addedFoodProducts: [],
        },
        expect.objectContaining({ id: "dry", image: null }),
      ],
    });
    // 検索・画像・追加した商品
    expect(queries).toHaveLength(3);

    for (const [filter, ids] of [
      [{ keyword: "ちゅーる" }, ["tuna"]],
      [{ keyword: "味 メーカーB" }, ["dry"]],
      [{ textureType: "DRY" }, ["dry"]],
      [{ lifeStage: "SENIOR" }, ["tuna"]],
      [{ targetBreed: "ペルシャ" }, ["dry"]],
      [{ manufacturer: "C" }, []],
    ] as const) {
      const { data } = await execute(SEARCH, { filter });
      expect(
        data.searchCatalogFoodProducts.items.map(
          ({ id }: { id: string }) => id,
        ),
      ).toEqual(ids);
    }
  });

  it("1 件を ID で読む", async () => {
    const query = `query ($id: ID!) { catalogFoodProduct(id: $id) { name } }`;
    const found = await execute(query, { id: "tuna" });
    expect(found.data.catalogFoodProduct).toEqual({ name: "まぐろ味" });
    expect(errorCodeOf(await execute(query, { id: "missing" }))).toBe(
      "NOT_FOUND",
    );
  });
});

describe("家への追加", () => {
  it("選んだ内容量と画像を写す。もう追加してあれば、その商品を返す", async () => {
    const store = vi
      .spyOn(storage, "storeMediaAsset")
      .mockResolvedValue({} as never);
    const added = await execute(ADD, { id: "tuna", input: TO_HOUSE_1 });
    const { foodProduct, mediaError } = added.data.addCatalogFoodProduct;
    expect(mediaError).toBe(null);
    expect(foodProduct).toEqual({
      id: expect.any(String),
      name: "まぐろ味",
      packageAmountG: 14,
      packageUnit: "本",
      household: { id: "house-1" },
    });
    expect(store.mock.calls[0][0]).toMatchObject({
      recordType: "food_product",
      recordId: foodProduct.id,
    });

    const again = await execute(ADD, {
      id: "tuna",
      input: { householdId: "house-1", packageAmountG: 1500 },
    });
    expect(again.data.addCatalogFoodProduct.foodProduct).toEqual(foodProduct);
    expect(store).toHaveBeenCalledTimes(1);

    const { data } = await execute(SEARCH, { filter: { keyword: "まぐろ" } });
    expect(data.searchCatalogFoodProducts.items[0].addedFoodProducts).toEqual([
      { id: foodProduct.id, household: { id: "house-1" }, archivedAt: null },
    ]);
  });

  it("画像だけを写せなかったときは、商品は追加したまま、理由を mediaError に入れる", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const store = vi.spyOn(storage, "storeMediaAsset");
    const add = async () =>
      (await execute(ADD, { id: "tuna", input: TO_HOUSE_1 })).data
        .addCatalogFoodProduct;

    store.mockRejectedValueOnce(
      new MediaUploadError("保存容量の上限を超えています", 507),
    );
    expect(await add()).toMatchObject({
      foodProduct: { name: "まぐろ味" },
      mediaError: { code: "FAILED", message: "保存容量の上限を超えています" },
    });

    await db.delete(foodProducts);
    store.mockRejectedValueOnce(new Error("R2 のエラー"));
    expect(await add()).toMatchObject({
      foodProduct: { name: "まぐろ味" },
      mediaError: {
        code: "FAILED",
        message: "画像を写せませんでした。商品の編集から登録し直してください",
      },
    });
  });

  it("ほかの人の家に追加した商品は見せない", async () => {
    await db.insert(foodProducts).values({
      id: "others",
      householdId: "house-2",
      catalogFoodProductId: "tuna",
      name: "まぐろ味",
      kcalPer100g: 80,
      packageAmountG: 14,
      nutritionType: "general",
      textureType: "wet",
    });
    const { data } = await execute(SEARCH, { filter: { keyword: "まぐろ" } });
    expect(data.searchCatalogFoodProducts.items[0].addedFoodProducts).toEqual(
      [],
    );
  });

  it("追加できない理由を、画面と同じ文言で返す", async () => {
    const add = async (id: string, input: object) =>
      (await execute(ADD, { id, input: { ...TO_HOUSE_1, ...input } }))
        .errors?.[0];

    expect(await add("tuna", { packageAmountG: 15 })).toMatchObject({
      extensions: {
        code: "BAD_USER_INPUT",
        fieldErrors: {
          packageAmountG: [
            "選んだ内容量は候補から外れました。ページを読み込み直して選び直してください",
          ],
        },
      },
    });
    const notFound = {
      message:
        "追加できませんでした。商品が削除されたか、選んだ家に所属していない可能性があります",
      extensions: { code: "NOT_FOUND" },
    };
    expect(await add("missing", {})).toMatchObject(notFound);
    expect(await add("tuna", { householdId: "house-2" })).toMatchObject(
      notFound,
    );
    expect(await add("tuna", { householdId: "missing" })).toMatchObject(
      notFound,
    );
    expect(await db.select().from(foodProducts)).toEqual([]);

    vi.spyOn(storage, "storeMediaAsset").mockResolvedValue({} as never);
    await execute(ADD, { id: "tuna", input: TO_HOUSE_1 });
    await db
      .update(foodProducts)
      .set({ archivedAt: new Date() })
      .where(eq(foodProducts.householdId, "house-1"));
    expect(await add("tuna", {})).toMatchObject({
      message: "この商品は保管庫にあります。使うときは保管庫から戻してください",
      extensions: { code: "CONFLICT" },
    });
  });
});
