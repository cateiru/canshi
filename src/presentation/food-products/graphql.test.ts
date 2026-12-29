// @vitest-environment node
import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createFoodProduct } from "@/application/food-products/mutations";
import {
  feedingPresetItems,
  feedingPresets,
  feedingRecordItems,
  feedingRecords,
  foodProducts,
  mediaAssets,
  type User,
} from "@/db/schema";
import { createTestDb, TEST_D1, type TestDb } from "@/db/testing/testDb";
import { foodProductFormSchema } from "@/domain/food-products/schema";
import {
  errorCodeOf,
  executeGraphql,
} from "@/features/graphql/testing/executeGraphql";
import { insertHouseholds } from "@/features/graphql/testing/fixtures";
import { createFakeBucket } from "@/features/media/testing/fakeBucket";

vi.mock("@/db/client", () => import("@/db/testing/testDb"));

let db: TestDb;
let queries: string[];
let user: User;
let r2: ReturnType<typeof createFakeBucket>;

const PRODUCT = {
  kcalPer100g: 380,
  packageAmountG: 1500,
  nutritionType: "complete",
  textureType: "dry",
} as const;

beforeEach(async () => {
  ({ db, queries } = await createTestDb());
  ({ user } = await insertHouseholds(db));
  r2 = createFakeBucket();
  await db.insert(foodProducts).values([
    {
      ...PRODUCT,
      id: "food",
      householdId: "house-1",
      name: "カリカリ",
      manufacturer: "メーカー",
      packageUnit: "袋",
      lifeStages: ["adult"],
      createdAt: new Date("2026-11-02T00:00:00Z"),
    },
    {
      ...PRODUCT,
      id: "food-2",
      householdId: "house-1",
      name: "ウェット",
      createdAt: new Date("2026-11-01T00:00:00Z"),
    },
    {
      ...PRODUCT,
      id: "stored",
      householdId: "house-1",
      name: "むかしの",
      archivedAt: new Date("2026-11-03T00:00:00Z"),
    },
    { ...PRODUCT, id: "others", householdId: "house-2", name: "よその" },
  ]);
});

const execute = (query: string, variables?: Record<string, unknown>) =>
  executeGraphql(user, query, variables, { env: { MEDIA_BUCKET: r2.bucket } });

const FIELDS = `
  id household { id } name manufacturer amountUnit kcalPer100g packageAmountG packageUnit
  nutritionType textureType lifeStages targetBreed archivedAt image { id } usedIn
`;
const PRODUCT_QUERY = `query ($id: ID!) { foodProduct(id: $id) { ${FIELDS} } }`;
const CREATE = `mutation ($input: CreateFoodProductInput!) {
  createFoodProduct(input: $input) { foodProduct { ${FIELDS} } mediaError { code message } }
}`;
const UPDATE = `mutation ($id: ID!, $input: UpdateFoodProductInput!) {
  updateFoodProduct(id: $id, input: $input) { foodProduct { ${FIELDS} } mediaError { code message } }
}`;
const DELETE = `mutation ($id: ID!) { deleteFoodProduct(id: $id) }`;
const ARCHIVE = `mutation ($id: ID!) { archiveFoodProduct(id: $id) { foodProduct { id archivedAt } } }`;
const RESTORE = `mutation ($id: ID!) { restoreFoodProduct(id: $id) { foodProduct { id archivedAt } } }`;

const INPUT = {
  name: " スープ ",
  manufacturer: null,
  amountUnit: "ML",
  kcalPer100g: 40.5,
  packageAmountG: 40,
  packageUnit: "1袋",
  nutritionType: "GENERAL",
  textureType: "SOUP",
  lifeStages: ["SENIOR", "KITTEN"],
  targetBreed: "ペルシャ",
};

async function findProduct(id: string) {
  const [product] = await db
    .select()
    .from(foodProducts)
    .where(eq(foodProducts.id, id));
  return product;
}

/** 商品の画像と、これから付ける下書き */
async function insertImage(id: string, recordId?: string) {
  await db.insert(mediaAssets).values({
    id,
    uploadedByUserId: "user-1",
    recordType: recordId ? "food_product" : "pending",
    recordId: recordId ?? id,
    objectKey: id,
    mimeType: "image/webp",
  });
  r2.keys.add(id);
}

/** `food` をプリセットで、`food-2` をごはんの記録で使う */
async function useProducts() {
  await db.insert(feedingPresets).values({
    id: "preset",
    householdId: "house-1",
    name: "朝ごはん",
    mode: "strict",
  });
  await db.insert(feedingPresetItems).values({
    presetId: "preset",
    foodProductId: "food",
    givenAmountG: 30,
  });
  await db.insert(feedingRecords).values({
    id: "feeding",
    catId: "cat-1",
    mode: "strict",
    occurredAt: new Date("2026-11-05T08:00:00Z"),
  });
  await db.insert(feedingRecordItems).values({
    feedingRecordId: "feeding",
    foodProductId: "food-2",
    givenAmountG: 30,
  });
}

describe("ごはん商品の読み取り", () => {
  it("家の商品と保管庫の商品を分けて返し、件数によらず同じ回数で読む", async () => {
    await insertImage("image", "food");
    await useProducts();
    queries.length = 0;
    const { data, errors } = await execute(`{
      households {
        foodProducts { id image { id } usedIn }
        stored: foodProducts(isArchived: true) { id archivedAt }
      }
    }`);
    expect(errors).toBeUndefined();
    expect(data.households).toEqual([
      {
        foodProducts: [
          { id: "food", image: { id: "image" }, usedIn: ["FEEDING_PRESET"] },
          { id: "food-2", image: null, usedIn: ["FEEDING_RECORD"] },
        ],
        stored: [{ id: "stored", archivedAt: "2026-11-03T00:00:00.000Z" }],
      },
    ]);
    // 家・商品・保管庫の商品・画像・使っているもの（記録とプリセット）
    expect(queries).toHaveLength(6);
  });
});

describe("ごはん商品の登録・編集", () => {
  it("画面のフォームで登録したときと同じ値になる", async () => {
    await insertImage("draft");
    const { data, errors } = await execute(CREATE, {
      input: { ...INPUT, householdId: "house-1", imageId: "draft" },
    });
    expect(errors).toBeUndefined();
    const { foodProduct, mediaError } = data.createFoodProduct;
    expect(mediaError).toBeNull();
    expect(foodProduct).toEqual({
      ...INPUT,
      id: expect.any(String),
      household: { id: "house-1" },
      name: "スープ",
      packageUnit: "袋",
      lifeStages: ["KITTEN", "SENIOR"],
      archivedAt: null,
      image: { id: "draft" },
      usedIn: [],
    });

    const formId = await createFoodProduct(
      "user-1",
      "house-1",
      foodProductFormSchema.parse({
        name: " スープ ",
        manufacturer: "",
        amountUnit: "ml",
        kcalPer100g: "40.5",
        packageAmountG: "40",
        packageUnit: "1袋",
        nutritionType: "general",
        textureType: "soup",
        lifeStages: ["senior", "kitten"],
        targetBreed: "ペルシャ",
      }),
      TEST_D1,
    );
    const ignored = { id: null, createdAt: null, updatedAt: null };
    expect({ ...(await findProduct(foodProduct.id)), ...ignored }).toEqual({
      ...(await findProduct(formId as string)),
      ...ignored,
    });
  });

  it("省略した項目は変えず、null にした項目は空にする", async () => {
    const before = await execute(PRODUCT_QUERY, { id: "food" });
    const renamed = await execute(UPDATE, {
      id: "food",
      input: { name: "カリカリ 改" },
    });
    expect(renamed.data.updateFoodProduct.foodProduct).toEqual({
      ...before.data.foodProduct,
      name: "カリカリ 改",
    });
    const cleared = await execute(UPDATE, {
      id: "food",
      input: { manufacturer: null, packageUnit: null, lifeStages: null },
    });
    expect(cleared.data.updateFoodProduct.foodProduct).toMatchObject({
      name: "カリカリ 改",
      manufacturer: null,
      packageUnit: null,
      lifeStages: [],
      kcalPer100g: 380,
    });
  });

  it("画像を差し替え、null で外す。見つからなければ理由を返す", async () => {
    await insertImage("old", "food");
    await insertImage("new");
    const setImage = async (imageId?: string | null) =>
      (await execute(UPDATE, { id: "food", input: { imageId } })).data
        .updateFoodProduct;

    expect((await setImage()).foodProduct.image).toEqual({ id: "old" });
    expect((await setImage("new")).foodProduct.image).toEqual({ id: "new" });
    expect([...r2.keys]).toEqual(["new"]);
    expect((await setImage(null)).foodProduct.image).toBeNull();
    expect([...r2.keys]).toEqual([]);
    expect((await setImage("missing")).mediaError).toEqual({
      code: "MEDIA_NOT_FOUND",
      message:
        "記録は保存しましたが、1 件の添付が見つかりませんでした。もう一度選び直してから保存してください",
    });
  });

  it("入力のエラーを、画面と同じ文言で項目ごとに返す", async () => {
    const { errors } = await execute(CREATE, {
      input: {
        ...INPUT,
        householdId: "house-1",
        name: " ",
        kcalPer100g: 0,
        packageAmountG: -1,
        packageUnit: "あ".repeat(11),
      },
    });
    expect(errors?.[0].extensions).toEqual({
      code: "BAD_USER_INPUT",
      fieldErrors: {
        name: ["商品名を入力してください"],
        kcalPer100g: ["カロリーは0より大きい値を入力してください"],
        packageAmountG: ["内容量は0より大きい値を入力してください"],
        packageUnit: ["単位は10文字以内で入力してください"],
      },
    });

    for (const householdId of ["house-2", "missing"]) {
      const { errors } = await execute(CREATE, {
        input: { ...INPUT, householdId },
      });
      expect(errors?.[0].extensions).toEqual({
        code: "BAD_USER_INPUT",
        fieldErrors: { householdId: ["所属している家を選択してください"] },
      });
    }
  });
});

describe("保管庫と削除", () => {
  it("保管庫に移して戻す。どちらも、もう済んでいれば何もせずに成功する", async () => {
    for (let count = 0; count < 2; count += 1) {
      const { data } = await execute(ARCHIVE, { id: "food" });
      expect(data.archiveFoodProduct.foodProduct.archivedAt).not.toBeNull();
    }
    for (let count = 0; count < 2; count += 1) {
      const { data } = await execute(RESTORE, { id: "food" });
      expect(data.restoreFoodProduct.foodProduct.archivedAt).toBeNull();
    }
  });

  it("保管庫の商品は、編集も削除もできない", async () => {
    for (const result of [
      await execute(UPDATE, { id: "stored", input: { name: "x" } }),
      await execute(DELETE, { id: "stored" }),
    ]) {
      expect(result.errors?.[0]).toMatchObject({
        message:
          "この商品は保管庫にあるため編集・削除できません。先に保管庫から戻してください",
        extensions: { code: "CONFLICT" },
      });
    }
  });

  it("使われている商品は、理由を返して削除しない", async () => {
    await useProducts();
    for (const [query, id, message] of [
      [DELETE, "food", "この商品を使ったプリセットがあるため削除できません"],
      [DELETE, "food-2", "この商品を使ったごはん記録があるため削除できません"],
      [
        ARCHIVE,
        "food",
        "この商品を使ったプリセットがあるため保管庫に移動できません",
      ],
    ]) {
      const { errors } = await execute(query, { id });
      expect(errors?.[0]).toMatchObject({
        message,
        extensions: { code: "CONFLICT" },
      });
    }
    expect(await findProduct("food")).toMatchObject({ archivedAt: null });
  });

  it("商品を、画像ごと削除する", async () => {
    await insertImage("image", "food");
    expect(await execute(DELETE, { id: "food" })).toEqual({
      data: { deleteFoodProduct: "food" },
    });
    expect(await findProduct("food")).toBeUndefined();
    expect([...r2.keys]).toEqual([]);
  });
});

it("別の家の商品は、存在しない商品と同じ応答になり、何も変わらない", async () => {
  await insertImage("image", "others");
  const before = await findProduct("others");
  for (const [query, variables] of [
    [PRODUCT_QUERY, {}],
    [UPDATE, { input: { name: "のっとり", imageId: null } }],
    [DELETE, {}],
    [ARCHIVE, {}],
    [RESTORE, {}],
  ] as const) {
    const other = await execute(query, { id: "others", ...variables });
    const missing = await execute(query, { id: "missing", ...variables });
    expect(errorCodeOf(other)).toBe("NOT_FOUND");
    expect(other.errors?.[0]).toMatchObject({
      message: "商品が見つかりませんでした",
      extensions: missing.errors?.[0].extensions,
    });
    expect(missing.errors?.[0].message).toBe("商品が見つかりませんでした");
  }
  expect(await findProduct("others")).toEqual(before);
  expect([...r2.keys]).toEqual(["image"]);
});
