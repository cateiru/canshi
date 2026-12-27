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
  cats,
  feedingPresetItems,
  feedingPresets,
  feedingRecordItems,
  feedingRecords,
  foodProducts,
  householdMembers,
  households,
  recordChangeLogs,
  users,
} from "@/db/schema";

// ごはん商品・プリセットを家に属させたことによる絞り込みと認可を、プリセット・ごはん記録の
// Server Action とクエリを通して確かめる（ごはん商品だけの操作は `application/mutations.test.ts`）
let db: ReturnType<typeof getDb>;
let sqlite: Database;
let SQL: Awaited<ReturnType<typeof initSqlJs>>;
let beforeBatch: (() => Promise<void>) | undefined;
vi.mock("@/db/client", () => ({ getDb: () => db }));
vi.mock("@/features/media/infrastructure/storage", () => ({
  deleteMediaAssetsByRecord: vi.fn(),
}));
vi.mock("@/features/media/presentation/attach", () => ({
  syncRecordMediaFromForm: vi.fn(async () => undefined),
}));
vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    throw new Error(`redirect:${url}`);
  },
}));
// ログイン中のユーザーは既定で user-1（household-1 のメンバー）とし、`asUser` で切り替える。
// 猫単位の認可（requireCatAccess）は、実際と同じくユーザーの家の猫だけを許可する
let currentUserId = "user-1";
vi.mock("@/features/auth/presentation/session", async () => {
  const { getCatForUser } = await import(
    "@/features/households/infrastructure/queries"
  );
  const requireCatAccess = async (catId: string) => {
    const cat = await getCatForUser(currentUserId, catId);
    if (!cat) throw new Error("notFound");
    return { user: { id: currentUserId }, cat };
  };
  return {
    requireUser: async () => ({ id: currentUserId }),
    requireCatAccess,
    requireWritableCatAccess: requireCatAccess,
  };
});

async function asUser<T>(userId: string, fn: () => Promise<T>): Promise<T> {
  currentUserId = userId;
  try {
    return await fn();
  } finally {
    currentUserId = "user-1";
  }
}

const { listFoodProductsForRecordEdit } = await import(
  "../infrastructure/queries"
);
const {
  createFeedingPresetAction,
  updateFeedingPresetAction,
  deleteFeedingPresetAction,
} = await import("@/features/feeding-presets/presentation/actions");
const { listFeedingPresetsForUser, getFeedingPresetForUser } = await import(
  "@/features/feeding-presets/infrastructure/queries"
);
const { createFeedingRecordAction, updateFeedingRecordAction } = await import(
  "@/features/feeding-records/presentation/actions"
);
const { listRecentlyUsedFoodProductIds } = await import(
  "@/features/feeding-records/infrastructure/queries"
);

function form(values: Record<string, string>) {
  const data = new FormData();
  for (const [key, value] of Object.entries(values)) {
    data.append(key, value);
  }
  return data;
}
function presetForm(
  foodProductId: string,
  values: Record<string, string> = {},
) {
  return form({
    name: "朝ごはん",
    mode: "strict",
    "items.0.foodProductId": foodProductId,
    "items.0.givenAmountG": "30",
    ...values,
  });
}
function recordForm(
  foodProductId: string,
  values: Record<string, string> = {},
) {
  return form({
    occurredDate: "2026-10-08",
    occurredTime: "08:00",
    mode: "strict",
    "items.0.foodProductId": foodProductId,
    "items.0.givenAmountG": "30",
    "items.0.leftoverAmountG": "0",
    ...values,
  });
}
async function addProduct(id: string, householdId: string | null) {
  await db.insert(foodProducts).values({
    id,
    householdId,
    name: id,
    kcalPer100g: 380,
    packageAmountG: 500,
    nutritionType: "complete",
    textureType: "dry",
  });
}

beforeAll(async () => {
  SQL = await initSqlJs();
});
beforeEach(async () => {
  vi.clearAllMocks();
  beforeBatch = undefined;
  sqlite = new SQL.Database();
  const raw = drizzle(sqlite);
  await migrate(raw, { migrationsFolder: "./drizzle" });
  sqlite.run("PRAGMA foreign_keys = ON");
  // 実際の SQLite トランザクションで D1 の batch を再現する。`beforeBatch` で、Action の確認から
  // batch の実行までの間に起きた変更（家から外されるなど）を差し込める
  const batch = async (statements: PromiseLike<unknown>[]) => {
    await beforeBatch?.();
    const results: unknown[] = [];
    for (const statement of statements) {
      results.push(await statement);
    }
    return results;
  };
  db = Object.assign(raw, { batch }) as unknown as ReturnType<typeof getDb>;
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
  await db.insert(cats).values([
    { id: "tama", name: "たま", sex: "female", householdId: "household-1" },
    { id: "kuro", name: "クロ", sex: "male", householdId: "household-2" },
  ]);
  await addProduct("food-1", "household-1");
  await addProduct("food-2", "household-2");
  await addProduct("food-legacy", null);
});
afterEach(() => sqlite.close());

describe("保管庫", () => {
  async function archive(id: string, archivedAt = new Date("2026-10-05")) {
    await db
      .update(foodProducts)
      .set({ archivedAt })
      .where(eq(foodProducts.id, id));
  }
  const ids = (products: { id: string }[]) =>
    products.map((product) => product.id);

  it("ごはん記録には新しく選べないが、もともと使っている記録の編集では残せる", async () => {
    await expect(
      createFeedingRecordAction("tama", {}, recordForm("food-1")),
    ).resolves.toEqual({ redirectTo: "/cats/tama/feeding-records" });
    const [meal] = await db.select().from(feedingRecords);
    await addProduct("food-other", "household-1");
    await archive("food-1");
    await archive("food-other");
    const formError =
      "選択された商品は保管庫にあります。保管庫から戻すか、別の商品を選んでください";

    expect(
      await createFeedingRecordAction("tama", {}, recordForm("food-1")),
    ).toEqual({ formError });
    expect(await db.select().from(feedingRecords)).toHaveLength(1);

    // 編集の選択肢には、記録が使っている保管庫の商品だけを足す
    await addProduct("food-active", "household-1");
    expect(
      ids(await listFoodProductsForRecordEdit("household-1", ["food-1"])),
    ).toEqual(["food-active", "food-1"]);
    const edited = recordForm("food-1");
    edited.set("items.0.givenAmountG", "50");
    expect(
      await updateFeedingRecordAction("tama", meal.id, {}, edited),
    ).toEqual({ redirectTo: "/cats/tama/feeding-records" });
    expect(await db.select().from(feedingRecordItems)).toMatchObject([
      { foodProductId: "food-1", givenAmountG: 50 },
    ]);
    // もともと使っていない保管庫の商品には変えられない
    expect(
      await updateFeedingRecordAction(
        "tama",
        meal.id,
        {},
        recordForm("food-other"),
      ),
    ).toEqual({ formError });
    expect(await db.select().from(feedingRecordItems)).toMatchObject([
      { foodProductId: "food-1", givenAmountG: 50 },
    ]);
  });

  it("ごはん記録の確認の後に、新しく選んだ商品が保管庫へ移された場合は何も書き込まない", async () => {
    await addProduct("food-kitten", "household-1");
    await createFeedingRecordAction("tama", {}, recordForm("food-1"));
    const [meal] = await db.select().from(feedingRecords);
    // 記録がもともと使っている商品は、保管庫にあっても残せる
    await archive("food-1");
    const values = {
      occurredTime: "09:00",
      "items.0.givenAmountG": "50",
      "items.1.foodProductId": "food-kitten",
      "items.1.givenAmountG": "10",
      "items.1.leftoverAmountG": "0",
    };
    const formError =
      "選択された商品は保管庫にあります。保管庫から戻すか、別の商品を選んでください";
    const before = {
      records: await db.select().from(feedingRecords),
      items: await db.select().from(feedingRecordItems),
      logs: await db.select().from(recordChangeLogs),
    };
    const expectUnchanged = async () => {
      expect({
        records: await db.select().from(feedingRecords),
        items: await db.select().from(feedingRecordItems),
        logs: await db.select().from(recordChangeLogs),
      }).toEqual(before);
    };

    beforeBatch = () => archive("food-kitten");
    expect(
      await updateFeedingRecordAction(
        "tama",
        meal.id,
        {},
        recordForm("food-1", values),
      ),
    ).toEqual({ formError });
    await expectUnchanged();

    await db
      .update(foodProducts)
      .set({ archivedAt: null })
      .where(eq(foodProducts.id, "food-kitten"));
    expect(
      await createFeedingRecordAction("tama", {}, recordForm("food-kitten")),
    ).toEqual({ formError });
    await expectUnchanged();

    // 移されなければ、もともと使っている保管庫の商品と一緒に保存でき、古い明細は残らない
    beforeBatch = undefined;
    await db
      .update(foodProducts)
      .set({ archivedAt: null })
      .where(eq(foodProducts.id, "food-kitten"));
    expect(
      await updateFeedingRecordAction(
        "tama",
        meal.id,
        {},
        recordForm("food-1", values),
      ),
    ).toEqual({ redirectTo: "/cats/tama/feeding-records" });
    expect(
      await db
        .select()
        .from(feedingRecordItems)
        .orderBy(feedingRecordItems.sortOrder),
    ).toMatchObject([
      { foodProductId: "food-1", givenAmountG: 50 },
      { foodProductId: "food-kitten", givenAmountG: 10 },
    ]);
  });

  it("最近与えた商品（記録フォームの初期選択）には含めない", async () => {
    await addProduct("food-active", "household-1");
    for (const [id, foodProductId, day] of [
      ["meal-1", "food-active", "01"],
      ["meal-2", "food-1", "02"],
    ]) {
      await db.insert(feedingRecords).values({
        id,
        catId: "tama",
        occurredAt: new Date(`2026-10-${day}T08:00:00Z`),
      });
      await db
        .insert(feedingRecordItems)
        .values({ feedingRecordId: id, foodProductId, sortOrder: 0 });
    }
    await archive("food-1");

    expect(
      (await listRecentlyUsedFoodProductIds(["tama"])).get("tama"),
    ).toEqual(["food-active"]);
  });

  it("プリセットには選べず、確認の後に移された場合も明細を欠けさせない", async () => {
    await addProduct("food-kitten", "household-1");
    await db
      .insert(feedingPresets)
      .values({ id: "preset-1", householdId: "household-1", name: "朝" });
    await db.insert(feedingPresetItems).values({
      presetId: "preset-1",
      foodProductId: "food-1",
      givenAmountG: 20,
    });
    const formError =
      "選択された商品は保管庫にあります。保管庫から戻すか、別の商品を選んでください";
    const values = {
      householdId: "household-1",
      "items.1.foodProductId": "food-kitten",
      "items.1.givenAmountG": "10",
    };
    const expectUnchanged = async () => {
      expect(await db.select().from(feedingPresets)).toMatchObject([
        { id: "preset-1", name: "朝" },
      ]);
      expect(await db.select().from(feedingPresetItems)).toMatchObject([
        { presetId: "preset-1", foodProductId: "food-1", givenAmountG: 20 },
      ]);
    };

    // 確認の後、保存の直前に保管庫へ移された場合
    beforeBatch = () => archive("food-kitten");
    expect(
      await createFeedingPresetAction({}, presetForm("food-1", values)),
    ).toEqual({ formError });
    await expectUnchanged();
    await db.update(foodProducts).set({ archivedAt: null });
    expect(
      await updateFeedingPresetAction(
        "preset-1",
        {},
        presetForm("food-1", values),
      ),
    ).toEqual({ formError });
    await expectUnchanged();

    // はじめから保管庫にある場合
    beforeBatch = undefined;
    expect(
      await createFeedingPresetAction({}, presetForm("food-1", values)),
    ).toEqual({ formError });
    expect(
      await updateFeedingPresetAction(
        "preset-1",
        {},
        presetForm("food-1", values),
      ),
    ).toEqual({ formError });
    await expectUnchanged();
  });
});

describe("ごはんプリセット", () => {
  it("選んだ家にプリセットを登録し、その家のメンバーにだけ見せる", async () => {
    await expect(
      createFeedingPresetAction(
        {},
        presetForm("food-1", { householdId: "household-1" }),
      ),
    ).resolves.toEqual({ redirectTo: "/feeding-presets" });

    const [preset] = await listFeedingPresetsForUser("user-1");
    expect(preset).toMatchObject({
      householdId: "household-1",
      items: [{ foodProductId: "food-1" }],
    });
    expect(await listFeedingPresetsForUser("user-2")).toEqual([]);
    expect(await getFeedingPresetForUser("user-2", preset.id)).toBeNull();
  });

  it("明細に別の家の商品は使えない", async () => {
    const result = await createFeedingPresetAction(
      {},
      presetForm("food-2", { householdId: "household-1" }),
    );

    expect(result).toEqual({
      formError: "選択された商品が見つかりませんでした",
    });
    expect(await db.select().from(feedingPresets)).toEqual([]);
  });

  it("所属していない家には登録できない", async () => {
    const result = await createFeedingPresetAction(
      {},
      presetForm("food-2", { householdId: "household-2" }),
    );

    expect(result.fieldErrors?.householdId).toEqual([
      "所属している家を選択してください",
    ]);
    expect(await db.select().from(feedingPresets)).toEqual([]);
  });

  it("別の家のプリセットは編集・削除できず、編集でも別の家の商品は使えない", async () => {
    await db
      .insert(feedingPresets)
      .values({ id: "preset-2", householdId: "household-2", name: "夜" });
    await db.insert(feedingPresetItems).values({
      presetId: "preset-2",
      foodProductId: "food-2",
      givenAmountG: 20,
    });

    expect(
      await updateFeedingPresetAction("preset-2", {}, presetForm("food-1")),
    ).toEqual({ formError: "プリセットが見つかりませんでした" });
    expect(await deleteFeedingPresetAction("preset-2")).toEqual({
      error: "プリセットが見つかりませんでした",
    });
    expect(
      await asUser("user-2", () =>
        updateFeedingPresetAction("preset-2", {}, presetForm("food-1")),
      ),
    ).toEqual({ formError: "選択された商品が見つかりませんでした" });
    expect(await db.select().from(feedingPresetItems)).toMatchObject([
      { presetId: "preset-2", foodProductId: "food-2" },
    ]);
  });
});

describe("確認の後に家から外された場合", () => {
  async function leaveHousehold() {
    await db
      .delete(householdMembers)
      .where(eq(householdMembers.userId, "user-1"));
  }

  it("プリセットの登録・更新・削除は通らない", async () => {
    await db
      .insert(feedingPresets)
      .values({ id: "preset-1", householdId: "household-1", name: "朝" });
    await db.insert(feedingPresetItems).values({
      presetId: "preset-1",
      foodProductId: "food-1",
      givenAmountG: 20,
    });
    beforeBatch = leaveHousehold;

    expect(
      await createFeedingPresetAction(
        {},
        presetForm("food-1", { householdId: "household-1" }),
      ),
    ).toEqual({
      fieldErrors: { householdId: ["所属している家を選択してください"] },
    });
    await db.insert(householdMembers).values({
      householdId: "household-1",
      userId: "user-1",
    });
    expect(
      await updateFeedingPresetAction(
        "preset-1",
        {},
        presetForm("food-1", { name: "改", "items.0.givenAmountG": "50" }),
      ),
    ).toEqual({ formError: "プリセットが見つかりませんでした" });
    await db.insert(householdMembers).values({
      householdId: "household-1",
      userId: "user-1",
    });
    expect(await deleteFeedingPresetAction("preset-1")).toEqual({});

    expect(await db.select().from(feedingPresets)).toMatchObject([
      { id: "preset-1", name: "朝" },
    ]);
    expect(await db.select().from(feedingPresetItems)).toMatchObject([
      { presetId: "preset-1", givenAmountG: 20 },
    ]);
  });
});

describe("ごはん記録の商品", () => {
  it("確認の後に猫の家が変わった場合、記録の登録・更新は通らない", async () => {
    await db.insert(feedingRecords).values({
      id: "meal",
      catId: "tama",
      occurredAt: new Date("2026-10-01T08:00:00Z"),
    });
    await db.insert(feedingRecordItems).values({
      feedingRecordId: "meal",
      foodProductId: "food-1",
      givenAmountG: 20,
    });
    beforeBatch = async () => {
      await db
        .update(cats)
        .set({ householdId: "household-2" })
        .where(eq(cats.id, "tama"));
    };
    const error =
      "ねこの家が変わったため保存できませんでした。もう一度やり直してください";

    await expect(
      createFeedingRecordAction("tama", {}, recordForm("food-1")),
    ).resolves.toEqual({ formError: error });
    await db
      .update(cats)
      .set({ householdId: "household-1" })
      .where(eq(cats.id, "tama"));
    await expect(
      updateFeedingRecordAction("tama", "meal", {}, recordForm("food-1")),
    ).resolves.toEqual({ formError: error });

    expect(await db.select().from(feedingRecords)).toMatchObject([
      { id: "meal" },
    ]);
    expect(await db.select().from(feedingRecordItems)).toMatchObject([
      { feedingRecordId: "meal", foodProductId: "food-1", givenAmountG: 20 },
    ]);
  });

  it("猫の家の商品だけを記録に使える", async () => {
    await expect(
      createFeedingRecordAction("tama", {}, recordForm("food-2")),
    ).resolves.toEqual({ formError: "選択された商品が見つかりませんでした" });
    await expect(
      createFeedingRecordAction("tama", {}, recordForm("food-legacy")),
    ).resolves.toEqual({ formError: "選択された商品が見つかりませんでした" });
    expect(await db.select().from(feedingRecords)).toEqual([]);

    await expect(
      createFeedingRecordAction("tama", {}, recordForm("food-1")),
    ).resolves.toEqual({ redirectTo: "/cats/tama/feeding-records" });
    expect(await db.select().from(feedingRecords)).toMatchObject([
      {
        catId: "tama",
        occurredAt: new Date("2026-10-08T08:00:00Z"),
        mode: "strict",
      },
    ]);
    expect(await db.select().from(feedingRecordItems)).toMatchObject([
      {
        foodProductId: "food-1",
        givenAmountG: 30,
        leftoverAmountG: 0,
        estimatedIntakeG: 30,
        estimatedKcal: 114,
        givenAmountLevel: null,
        sortOrder: 0,
      },
    ]);
    expect(
      (await listRecentlyUsedFoodProductIds(["tama"])).get("tama"),
    ).toEqual(["food-1"]);
  });

  it("記録ですでに使っている商品でも、猫の家の商品でなければ保存し直せない", async () => {
    // 猫の家（household-1）と別の家の商品（food-2）を使った記録があったとする
    await db.insert(feedingRecords).values({
      id: "other-meal",
      catId: "tama",
      occurredAt: new Date("2026-10-01T08:00:00Z"),
    });
    await db.insert(feedingRecordItems).values({
      feedingRecordId: "other-meal",
      foodProductId: "food-2",
      givenAmountG: 20,
    });

    await expect(
      updateFeedingRecordAction("tama", "other-meal", {}, recordForm("food-2")),
    ).resolves.toEqual({ formError: "選択された商品が見つかりませんでした" });
    await expect(
      updateFeedingRecordAction("tama", "other-meal", {}, recordForm("food-1")),
    ).resolves.toEqual({ redirectTo: "/cats/tama/feeding-records" });
    // 最近使った商品には、猫の家の商品だけを出す
    expect(
      (await listRecentlyUsedFoodProductIds(["tama"])).get("tama"),
    ).toEqual(["food-1"]);
  });
});
