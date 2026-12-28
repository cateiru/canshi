// @vitest-environment node
import { asc, eq } from "drizzle-orm";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  feedingPresetItems,
  feedingPresets,
  foodProducts,
  type User,
} from "@/db/schema";
import { createTestDb, TEST_D1, type TestDb } from "@/db/testing/testDb";
import {
  errorCodeOf,
  executeGraphql,
} from "@/features/graphql/testing/executeGraphql";
import { insertHouseholds } from "@/features/graphql/testing/fixtures";
import {
  createFeedingPreset,
  reorderFeedingPresets,
} from "../application/mutations";
import { feedingPresetScreenFormSchema } from "../domain/schema";

vi.mock("@/db/client", () => import("@/db/testing/testDb"));

let db: TestDb;
let queries: string[];
let user: User;

const PRODUCT = {
  kcalPer100g: 380,
  packageAmountG: 1500,
  nutritionType: "complete",
  textureType: "dry",
} as const;

beforeEach(async () => {
  ({ db, queries } = await createTestDb());
  ({ user } = await insertHouseholds(db));
  await db.insert(foodProducts).values([
    { ...PRODUCT, id: "food", householdId: "house-1", name: "カリカリ" },
    {
      ...PRODUCT,
      id: "stored",
      householdId: "house-1",
      name: "むかしの",
      archivedAt: new Date("2026-11-03T00:00:00Z"),
    },
    { ...PRODUCT, id: "others", householdId: "house-2", name: "よその" },
  ]);
  await db.insert(feedingPresets).values([
    {
      id: "morning",
      householdId: "house-1",
      name: "朝ごはん",
      createdAt: new Date("2026-11-01T00:00:00Z"),
    },
    {
      // 基準量・増減率を持つ前のプリセット
      id: "old",
      householdId: "house-1",
      name: "夕ごはん",
      mode: "approximate",
      createdAt: new Date("2026-11-02T00:00:00Z"),
    },
    { id: "other", householdId: "house-2", name: "よそのごはん" },
  ]);
  await db.insert(feedingPresetItems).values([
    { presetId: "morning", foodProductId: "food", givenAmountG: 40 },
    { presetId: "old", foodProductId: "food", givenAmountLevel: "normal" },
    { presetId: "other", foodProductId: "others", givenAmountG: 40 },
  ]);
});

const FIELDS = `
  id household { id } name mode givenAmountRate leftoverRate
  items { foodProductId foodProductName amountUnit foodProduct { id } givenAmountG givenAmountLevel baseAmount }
`;
const READ = `query ($id: ID!) { feedingPreset(id: $id) { ${FIELDS} } }`;
const CREATE = `mutation ($input: CreateFeedingPresetInput!) {
  createFeedingPreset(input: $input) { feedingPreset { ${FIELDS} } }
}`;
const UPDATE = `mutation ($id: ID!, $input: UpdateFeedingPresetInput!) {
  updateFeedingPreset(id: $id, input: $input) { feedingPreset { ${FIELDS} } }
}`;
const DELETE = "mutation ($id: ID!) { deleteFeedingPreset(id: $id) }";
const REORDER = `mutation ($householdId: ID!, $ids: [ID!]!) {
  reorderFeedingPresets(householdId: $householdId, ids: $ids) {
    household { id feedingPresets { id } }
  }
}`;

const INPUT = {
  householdId: "house-1",
  name: " おやつ ",
  mode: "APPROXIMATE",
  leftoverRate: 10,
  items: [{ foodProductId: "food", givenAmountLevel: "LESS", baseAmount: 5 }],
};

const execute = (query: string, variables?: Record<string, unknown>) =>
  executeGraphql(user, query, variables);

const names = async () =>
  (await db.select().from(feedingPresets).orderBy(asc(feedingPresets.id))).map(
    ({ name }) => name,
  );

describe("ごはんのプリセットの読み取り", () => {
  it("家のプリセットを新しい順に、プリセットの数によらず同じ回数で読む", async () => {
    const LIST = `{ households { id feedingPresets { ${FIELDS} } } }`;
    queries.length = 0;
    const before = await execute(LIST);
    const queryCount = queries.length;
    expect(before.data.households).toHaveLength(1);
    expect(before.data.households[0].feedingPresets).toEqual([
      expect.objectContaining({ id: "old", mode: "APPROXIMATE" }),
      {
        id: "morning",
        household: { id: "house-1" },
        name: "朝ごはん",
        mode: "STRICT",
        givenAmountRate: null,
        leftoverRate: null,
        items: [
          {
            foodProductId: "food",
            foodProductName: "カリカリ",
            amountUnit: "G",
            foodProduct: { id: "food" },
            givenAmountG: 40,
            givenAmountLevel: null,
            baseAmount: null,
          },
        ],
      },
    ]);

    for (const name of ["a", "b", "c"]) {
      await execute(CREATE, { input: { ...INPUT, name } });
    }
    queries.length = 0;
    const after = await execute(LIST);
    expect(after.data.households[0].feedingPresets).toHaveLength(5);
    expect(queries).toHaveLength(queryCount);
  });
});

describe("ごはんのプリセットの書き込み", () => {
  it("登録する", async () => {
    const result = await execute(CREATE, { input: INPUT });

    expect(result.errors).toBe(undefined);
    expect(result.data.createFeedingPreset.feedingPreset).toEqual({
      id: expect.any(String),
      household: { id: "house-1" },
      name: "おやつ",
      mode: "APPROXIMATE",
      givenAmountRate: 5,
      leftoverRate: 10,
      items: [
        {
          foodProductId: "food",
          foodProductName: "カリカリ",
          amountUnit: "G",
          foodProduct: { id: "food" },
          givenAmountG: null,
          givenAmountLevel: "LESS",
          baseAmount: 5,
        },
      ],
    });
  });

  it("編集では、指定した項目だけを変える。量を変えなければ、基準量のない古いものも保存できる", async () => {
    const renamed = await execute(UPDATE, { id: "old", input: { name: "夜" } });
    expect(renamed.data.updateFeedingPreset.feedingPreset).toMatchObject({
      name: "夜",
      mode: "APPROXIMATE",
      items: [{ givenAmountLevel: "NORMAL", baseAmount: null }],
    });

    const changed = await execute(UPDATE, {
      id: "morning",
      input: { mode: INPUT.mode, items: INPUT.items },
    });
    expect(changed.data.updateFeedingPreset.feedingPreset).toMatchObject({
      name: "朝ごはん",
      mode: "APPROXIMATE",
      items: [{ givenAmountG: null, givenAmountLevel: "LESS", baseAmount: 5 }],
    });
  });

  it("削除する", async () => {
    expect((await execute(DELETE, { id: "morning" })).data).toEqual({
      deleteFeedingPreset: "morning",
    });
    expect(errorCodeOf(await execute(READ, { id: "morning" }))).toBe(
      "NOT_FOUND",
    );
  });

  it("入力のエラーは、画面と同じ文言を項目ごとに返す", async () => {
    const errorsOf = async (input: object) =>
      (await execute(CREATE, { input: { ...INPUT, ...input } })).errors?.[0]
        .extensions;

    expect(
      await errorsOf({
        name: "",
        items: [{ foodProductId: "food", givenAmountLevel: "LESS" }],
      }),
    ).toEqual({
      code: "BAD_USER_INPUT",
      fieldErrors: {
        name: ["プリセット名を入力してください"],
        "items.0.baseAmount": ["基準量を入力してください"],
      },
    });
    for (const [foodProductId, message] of [
      ["others", "選択された商品が見つかりませんでした"],
      ["missing", "選択された商品が見つかりませんでした"],
      ["stored", expect.stringContaining("保管庫")],
    ]) {
      expect(
        await errorsOf({
          items: [{ foodProductId, givenAmountLevel: "LESS", baseAmount: 5 }],
        }),
      ).toEqual({ code: "BAD_USER_INPUT", fieldErrors: { items: [message] } });
    }
  });
});

describe("ごはんのプリセットの並べ替え", () => {
  const reorder = (ids: string[], householdId = "house-1") =>
    execute(REORDER, { householdId, ids });
  /** 一覧とごはんの記録の画面で出す順番 */
  const order = async () => {
    const { data } = await execute(
      "{ households { feedingPresets { name } } }",
    );
    return data.households[0].feedingPresets.map(
      ({ name }: { name: string }) => name,
    );
  };

  it("指定した順に並べ替え、新しい並びを返す。更新日時は変えない", async () => {
    const updatedAt = new Date("2026-11-03T00:00:00Z");
    await db.update(feedingPresets).set({ updatedAt });
    expect(await order()).toEqual(["夕ごはん", "朝ごはん"]);

    const result = await reorder(["morning", "old"]);

    expect(result.errors).toBe(undefined);
    expect(result.data.reorderFeedingPresets.household).toEqual({
      id: "house-1",
      feedingPresets: [{ id: "morning" }, { id: "old" }],
    });
    expect(await order()).toEqual(["朝ごはん", "夕ごはん"]);
    const rows = await db.select().from(feedingPresets);
    expect(rows.map((row) => row.updatedAt)).toEqual(Array(3).fill(updatedAt));
  });

  it("並べ替えた後に登録したものは先頭に出し、編集しても順番は変えない", async () => {
    await reorder(["morning", "old"]);
    await execute(CREATE, { input: INPUT });
    expect(await order()).toEqual(["おやつ", "朝ごはん", "夕ごはん"]);

    await execute(UPDATE, { id: "old", input: { name: "夜" } });
    expect(await order()).toEqual(["おやつ", "朝ごはん", "夜"]);
  });

  it("並べ替えているあいだに足されたものは先頭に出し、消されたもの・別の家のものは無視する", async () => {
    await execute(CREATE, { input: INPUT });
    const result = await reorder(["missing", "morning", "other", "old"]);

    expect(result.errors).toBe(undefined);
    expect(await order()).toEqual(["おやつ", "朝ごはん", "夕ごはん"]);
    const [other] = await db
      .select()
      .from(feedingPresets)
      .where(eq(feedingPresets.id, "other"));
    expect(other.sortOrder).toBe(0);
  });

  it("空・重複した指定は断り、順番を変えない", async () => {
    for (const ids of [[], ["morning", "morning"]]) {
      expect(errorCodeOf(await reorder(ids))).toBe("BAD_USER_INPUT");
    }
    expect(await order()).toEqual(["夕ごはん", "朝ごはん"]);
  });

  it("所属していない家は、存在しない家と同じ応答にする", async () => {
    const missing = await reorder(["other"], "missing");
    expect(errorCodeOf(missing)).toBe("NOT_FOUND");
    expect(await reorder(["other"], "house-2")).toEqual(missing);
  });

  it("家を確かめてから保存するまでの間に外されていれば、並べ替えない", async () => {
    expect(
      await reorderFeedingPresets(user.id, "house-2", ["other"], TEST_D1),
    ).toBe(false);
    const [other] = await db
      .select()
      .from(feedingPresets)
      .where(eq(feedingPresets.id, "other"));
    expect(other.sortOrder).toBe(0);
  });
});

describe("ごはんのプリセットの認可", () => {
  it("所属していない家のプリセットは、存在しないものと同じ応答にし、何も変えない", async () => {
    const before = await names();
    const attempts = (id: string, householdId: string) =>
      Promise.all([
        execute(READ, { id }),
        execute(UPDATE, { id, input: { name: "x" } }),
        execute(DELETE, { id }),
        execute(CREATE, { input: { ...INPUT, householdId } }),
      ]);

    const missing = await attempts("missing", "missing");
    expect(missing.map(errorCodeOf)).toEqual(Array(4).fill("NOT_FOUND"));
    expect(await attempts("other", "house-2")).toEqual(missing);
    expect(await names()).toEqual(before);
  });

  it("所属していない家の商品があるか・保管庫にあるかを、エラーから区別できない", async () => {
    await db
      .update(foodProducts)
      .set({ archivedAt: new Date("2026-11-03T00:00:00Z") })
      .where(eq(foodProducts.id, "others"));

    for (const foodProductId of ["others", "missing"]) {
      const result = await execute(CREATE, {
        input: {
          ...INPUT,
          householdId: "house-2",
          items: [{ foodProductId, givenAmountLevel: "LESS", baseAmount: 5 }],
        },
      });
      expect(result.errors?.[0]).toMatchObject({
        message: "家が見つかりませんでした",
        extensions: { code: "NOT_FOUND" },
      });
    }
  });

  it("家を確かめてから保存するまでの間に外されていれば、登録しない", async () => {
    const before = await names();
    const data = feedingPresetScreenFormSchema.parse({
      name: "おやつ",
      mode: "strict",
      items: [{ foodProductId: "others", givenAmountG: 5 }],
    });
    expect(
      await createFeedingPreset(user.id, "house-2", data, TEST_D1),
    ).toHaveProperty("householdError");
    expect(await names()).toEqual(before);
  });
});
