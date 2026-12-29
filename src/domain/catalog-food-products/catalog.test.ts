// @vitest-environment node

import { eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/sql-js";
import { migrate } from "drizzle-orm/sql-js/migrator";
import initSqlJs, { type Database } from "sql.js";
import {
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";
import type { getDb } from "@/db/client";
import {
  catalogFoodProducts,
  foodProducts,
  householdMembers,
  households,
  mediaAssets,
  type NewCatalogFoodProduct,
  users,
} from "@/db/schema";
import { TEST_D1 } from "@/db/testing/testDb";
import type { MediaEnv } from "@/features/media/infrastructure/storage";
import { parseCatalogSearchParams } from "./search";

/** R2 の読み書きは差し替えているため、D1 だけを持つ */
const ENV = { DB: TEST_D1 } as MediaEnv;

// 共通のごはん商品の検索と、家への追加を、実際のマイグレーションを適用した DB で確かめる
let db: ReturnType<typeof getDb>;
let sqlite: Database;
let SQL: Awaited<ReturnType<typeof initSqlJs>>;
vi.mock("@/db/client", () => ({ getDb: () => db }));
vi.mock("@/features/media/infrastructure/storage", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  readMediaObject: vi.fn(async () => new Blob(["image"])),
  storeMediaAsset: vi.fn(async () => ({})),
}));

const { listAddedCatalogFoodProducts, searchCatalogFoodProducts } =
  await import("@/features/catalog-food-products/infrastructure/queries");
const { addCatalogFoodProductToHousehold } = await import(
  "@/features/catalog-food-products/application/mutations"
);
const { readMediaObject, storeMediaAsset } = await import(
  "@/features/media/infrastructure/storage"
);

async function addCatalog(
  values: Partial<NewCatalogFoodProduct> & { id: string; name: string },
) {
  await db.insert(catalogFoodProducts).values({
    kcalPer100g: 380,
    packageAmountG: 500,
    nutritionType: "complete",
    textureType: "dry",
    ...values,
  });
}

async function search(params: Record<string, string>) {
  const { items } = await searchCatalogFoodProducts(
    parseCatalogSearchParams(params),
    TEST_D1,
  );
  return items.map((item) => item.id);
}

function add(id: string, amountG: number, unit: string | null = null) {
  return addCatalogFoodProductToHousehold(
    "user-1",
    "household-1",
    id,
    {
      amountG,
      unit,
    },
    ENV,
  );
}

beforeAll(async () => {
  SQL = await initSqlJs();
});
beforeEach(async () => {
  vi.clearAllMocks();
  sqlite = new SQL.Database();
  const raw = drizzle(sqlite);
  await migrate(raw, { migrationsFolder: "./drizzle" });
  sqlite.run("PRAGMA foreign_keys = ON");
  db = raw as unknown as ReturnType<typeof getDb>;
  await db.insert(users).values([
    { id: "user-1", name: "管理者" },
    { id: "user-2", name: "別の家の人" },
  ]);
  await db.insert(households).values([
    { id: "household-1", name: "わが家" },
    { id: "household-2", name: "別の家" },
  ]);
  await db.insert(householdMembers).values([
    { householdId: "household-1", userId: "user-1" },
    { householdId: "household-2", userId: "user-2" },
  ]);
  await addCatalog({
    id: "dry-adult",
    name: "まぐろ味 カリカリ",
    manufacturer: "ねこフード",
    lifeStages: ["adult", "senior"],
  });
  await addCatalog({
    id: "wet-kitten",
    name: "子ねこ用 パウチ 100%まぐろ",
    manufacturer: "いなば",
    textureType: "wet",
    nutritionType: "general",
    packageAmountG: 40,
    packageUnit: "袋",
    lifeStages: ["kitten"],
    targetBreed: "ペルシャ",
  });
  await addCatalog({
    id: "no-maker",
    name: "かつお スープ",
    textureType: "soup",
  });
});
afterEach(() => sqlite.close());

describe("searchCatalogFoodProducts", () => {
  it("条件がなければすべてを、メーカー名・商品名の順（メーカー名なしは最後）に返す", async () => {
    expect(await search({})).toEqual(["wet-kitten", "dry-adult", "no-maker"]);
  });

  it("キーワードは語ごとに、商品名かメーカー名のどちらかに含まれる商品に絞る", async () => {
    expect(await search({ q: "まぐろ" })).toEqual(["wet-kitten", "dry-adult"]);
    expect(await search({ q: "ねこフード まぐろ" })).toEqual(["dry-adult"]);
    expect(await search({ q: "ねこフード かつお" })).toEqual([]);
  });

  it("キーワードの % と _ はワイルドカードとして扱わない", async () => {
    expect(await search({ q: "100%" })).toEqual(["wet-kitten"]);
    expect(await search({ q: "%" })).toEqual(["wet-kitten"]);
    expect(await search({ q: "_" })).toEqual([]);
  });

  it("キーワードは検索キーワードの一部に含まれる商品にも絞り、語ごとに別の項目に含まれていてもよい", async () => {
    await addCatalog({
      id: "churu",
      name: "CIAO ちゅ〜る まぐろ",
      manufacturer: "いなば",
      textureType: "wet",
      searchKeywords: ["ちゅーる", "ちゃおちゅーる", "50%_off"],
    });
    expect(await search({ q: "ちゅーる" })).toEqual(["churu"]);
    expect(await search({ q: "ちゃお" })).toEqual(["churu"]);
    // 商品名の一部でも見つかる
    expect(await search({ q: "ちゅ〜る" })).toEqual(["churu"]);
    // 1 語目はメーカー名、2 語目は検索キーワード、3 語目は商品名に含まれる
    expect(await search({ q: "いなば ちゃおちゅーる まぐろ" })).toEqual([
      "churu",
    ]);
    expect(await search({ q: "ちゅーる かつお" })).toEqual([]);
    // 検索キーワードの % と _ もワイルドカードとして扱わない
    expect(await search({ q: "50%_" })).toEqual(["churu"]);
    expect(await search({ q: "ちゅ_る" })).toEqual([]);
  });

  it("メーカー名・種類・区分・対象の猫・猫種で絞り込む", async () => {
    expect(await search({ manufacturer: "いな" })).toEqual(["wet-kitten"]);
    expect(await search({ textureType: "soup" })).toEqual(["no-maker"]);
    expect(await search({ nutritionType: "complete" })).toEqual([
      "dry-adult",
      "no-maker",
    ]);
    expect(await search({ lifeStage: "senior" })).toEqual(["dry-adult"]);
    expect(await search({ targetBreed: "ペルシャ" })).toEqual(["wet-kitten"]);
    expect(await search({ q: "まぐろ", lifeStage: "kitten" })).toEqual([
      "wet-kitten",
    ]);
  });

  it("上限より多く見つかったときは上限までを返し、hasMore を立てる", async () => {
    for (let index = 0; index < 50; index += 1) {
      await addCatalog({ id: `bulk-${index}`, name: `まとめ ${index}` });
    }
    const result = await searchCatalogFoodProducts(
      parseCatalogSearchParams({}),
      TEST_D1,
    );
    expect(result.items).toHaveLength(50);
    expect(result.hasMore).toBe(true);
  });
});

// 所属していない家・画像だけ写せなかったときなどは、presentation/graphql.test.ts で確かめる
describe("addCatalogFoodProductToHousehold", () => {
  it("内容を写した商品を家に追加し、画像を保存し直す", async () => {
    await db.insert(mediaAssets).values({
      id: "catalog-image",
      recordType: "catalog_food_product",
      recordId: "wet-kitten",
      objectKey: "catalog_food_product/wet-kitten/catalog-image",
      mimeType: "image/jpeg",
    });

    const result = await add("wet-kitten", 40, "袋");

    const [added] = await db
      .select()
      .from(foodProducts)
      .where(eq(foodProducts.householdId, "household-1"));
    expect(added).toMatchObject({
      name: "子ねこ用 パウチ 100%まぐろ",
      manufacturer: "いなば",
      amountUnit: "g",
      kcalPer100g: 380,
      packageAmountG: 40,
      packageUnit: "袋",
      nutritionType: "general",
      textureType: "wet",
      lifeStages: ["kitten"],
      targetBreed: "ペルシャ",
      catalogFoodProductId: "wet-kitten",
    });
    expect(result).toEqual({ foodProductId: added.id });
    expect(readMediaObject).toHaveBeenCalledWith(
      "catalog_food_product/wet-kitten/catalog-image",
      ENV,
    );
    expect(storeMediaAsset).toHaveBeenCalledWith(
      expect.objectContaining({
        recordType: "food_product",
        recordId: added.id,
        catId: null,
      }),
      ENV,
    );
    expect([
      ...(await listAddedCatalogFoodProducts("household-1", TEST_D1)).keys(),
    ]).toEqual(["wet-kitten"]);
    expect(await listAddedCatalogFoodProducts("household-2", TEST_D1)).toEqual(
      new Map(),
    );
  });

  it("同じ家にすでに追加した商品は重ねて追加せず、その商品を返す。画像がなければ保存しない", async () => {
    const added = await add("dry-adult", 500);
    expect(added).toEqual({ foodProductId: expect.any(String) });
    expect(await add("dry-adult", 500)).toEqual(added);
    expect(storeMediaAsset).not.toHaveBeenCalled();
    expect(await db.select().from(foodProducts)).toHaveLength(1);
    // 一意インデックスで、同時に追加されても DB に 2 件目は入らない
    expect(() =>
      sqlite.run(
        `INSERT INTO food_products (id, household_id, name, kcal_per_100g, package_amount_g, nutrition_type, texture_type, catalog_food_product_id)
        VALUES ('dup', 'household-1', 'x', 1, 1, 'complete', 'dry', 'dry-adult')`,
      ),
    ).toThrow(/UNIQUE/);
    // 手動で登録した商品（追加元なし）は同じ家にいくつあってもよい
    await db.insert(foodProducts).values([
      {
        id: "manual-1",
        householdId: "household-1",
        name: "a",
        kcalPer100g: 1,
        packageAmountG: 1,
        nutritionType: "complete",
        textureType: "dry",
      },
      {
        id: "manual-2",
        householdId: "household-1",
        name: "b",
        kcalPer100g: 1,
        packageAmountG: 1,
        nutritionType: "complete",
        textureType: "dry",
      },
    ]);
  });

  it("追加した商品が保管庫にあるときは、重ねて追加せず、保管庫にあることを返す", async () => {
    await add("dry-adult", 500);
    const [added] = await db.select().from(foodProducts);
    expect(await listAddedCatalogFoodProducts("household-1", TEST_D1)).toEqual(
      new Map([["dry-adult", { foodProductId: added.id, isArchived: false }]]),
    );

    await db
      .update(foodProducts)
      .set({ archivedAt: new Date("2026-10-05T00:00:00Z") })
      .where(eq(foodProducts.id, added.id));

    expect(await listAddedCatalogFoodProducts("household-1", TEST_D1)).toEqual(
      new Map([["dry-adult", { foodProductId: added.id, isArchived: true }]]),
    );
    expect(await add("dry-adult", 500)).toEqual({ failure: "archived" });
    expect(await db.select().from(foodProducts)).toHaveLength(1);
  });

  it("内容量の候補から選んだ内容量で追加する", async () => {
    await addCatalog({
      id: "multi-size",
      name: "ささみ スティック",
      packageAmountG: 70,
      packageSizes: [
        { amountG: 70, unit: null },
        { amountG: 12.3, unit: "本" },
      ],
    });
    await add("multi-size", 12.3, "本");
    const [added] = await db.select().from(foodProducts);
    expect(added).toMatchObject({
      name: "ささみ スティック",
      packageAmountG: 12.3,
      packageUnit: "本",
      catalogFoodProductId: "multi-size",
    });
  });

  it("ml の商品は、量の単位も写して追加する", async () => {
    await addCatalog({
      id: "milk",
      name: "ねこのミルク",
      textureType: "soup",
      amountUnit: "ml",
      kcalPer100g: 60,
      packageAmountG: 200,
    });
    await add("milk", 200);
    const [added] = await db.select().from(foodProducts);
    expect(added).toMatchObject({
      name: "ねこのミルク",
      amountUnit: "ml",
      kcalPer100g: 60,
      packageAmountG: 200,
      catalogFoodProductId: "milk",
    });
  });

  it("古い管理画面が元の内容量の列だけを更新していたら、その内容量で追加する", async () => {
    await addCatalog({
      id: "edited-by-old-admin",
      name: "古い管理画面で編集した商品",
      packageAmountG: 50,
      // 0050 で埋めたときの値のまま残っている
      packageSizes: [{ amountG: 40, unit: null }],
    });
    expect(await add("edited-by-old-admin", 40)).toEqual({
      failure: "packageSizeNotFound",
    });
    await add("edited-by-old-admin", 50);
    const [added] = await db.select().from(foodProducts);
    expect(added).toMatchObject({ packageAmountG: 50, packageUnit: null });
  });

  it("候補にない内容量では追加しない", async () => {
    await addCatalog({
      id: "multi-size",
      name: "ささみ スティック",
      packageAmountG: 70,
      packageSizes: [
        { amountG: 70, unit: null },
        { amountG: 12.3, unit: "本" },
      ],
    });
    const failure = "packageSizeNotFound";
    // 単位だけが違う
    expect(await add("multi-size", 12.3)).toEqual({ failure });
    expect(await add("multi-size", 500)).toEqual({ failure });
    // 候補が空の商品（候補を追加する前に登録された商品）は、元の内容量だけを候補とする
    expect(await add("dry-adult", 40)).toEqual({ failure });
    expect(await db.select().from(foodProducts)).toEqual([]);
  });

  it("共通のごはん商品を削除しても、家に追加した商品は追加元が空になって残る", async () => {
    await add("dry-adult", 500);
    await db
      .delete(catalogFoodProducts)
      .where(eq(catalogFoodProducts.id, "dry-adult"));
    const [added] = await db.select().from(foodProducts);
    expect(added).toMatchObject({
      name: "まぐろ味 カリカリ",
      catalogFoodProductId: null,
    });
  });
});
