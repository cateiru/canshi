// @vitest-environment node
import { asc, eq } from "drizzle-orm";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createFeedingRecord } from "@/application/feeding-records/mutations";
import {
  cats,
  feedingRecordItems,
  feedingRecords,
  feedingSchedules,
  foodProducts,
  notifications,
  recordChangeLogs,
  type User,
} from "@/db/schema";
import { createTestDb, TEST_D1, type TestDb } from "@/db/testing/testDb";
import { feedingRecordScreenFormSchema } from "@/domain/feeding-records/schema";
import {
  errorCodeOf,
  executeGraphql,
} from "@/features/graphql/testing/executeGraphql";
import { insertHouseholds } from "@/features/graphql/testing/fixtures";
import { userActor } from "@/features/shared/recordActor";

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
      id: "soup",
      householdId: "house-1",
      name: "スープ",
      amountUnit: "ml",
      kcalPer100g: 20,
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
  for (const catId of ["cat-1", "memorial", "other"]) {
    await insertRecord(`record-${catId}`, catId, "2026-11-01T08:30:00Z", [
      { foodProductId: catId === "other" ? "others" : "stored" },
    ]);
  }
});

/** 量った量の記録を入れる（食べた量 40、カロリー 152） */
async function insertRecord(
  id: string,
  catId: string,
  occurredAt: string,
  items: Partial<typeof feedingRecordItems.$inferInsert>[],
) {
  await db.insert(feedingRecords).values({
    id,
    catId,
    occurredAt: new Date(occurredAt),
    memo: "朝ごはん",
  });
  await db.insert(feedingRecordItems).values(
    items.map((item, index) => ({
      feedingRecordId: id,
      foodProductId: "food",
      givenAmountG: 50,
      leftoverAmountG: 10,
      estimatedIntakeG: 40,
      estimatedKcal: 152,
      sortOrder: index,
      ...item,
    })),
  );
}

const STRICT = {
  occurredDate: "2026-12-24",
  occurredTime: "07:05",
  mode: "STRICT",
  items: [
    { foodProductId: "food", givenAmountG: 50, leftoverAmountG: 10.5 },
    { foodProductId: "soup", givenAmountG: 30, leftoverAmountG: 0 },
  ],
  memo: "  夕ごはん  ",
};

const APPROXIMATE = {
  occurredDate: "2026-12-24",
  occurredTime: "07:05",
  mode: "APPROXIMATE",
  givenAmountRate: 20,
  items: [
    {
      foodProductId: "food",
      givenAmountLevel: "MORE",
      leftoverLevel: "LITTLE",
      baseAmount: 50,
    },
  ],
};

const FIELDS = `
  id occurredDate occurredTime mode givenAmountRate leftoverRate memo
  totals { intakeG intakeMl kcal }
  items {
    foodProductId foodProductName amountUnit foodProduct { id }
    givenAmountG leftoverAmountG givenAmountLevel leftoverLevel baseAmount
    estimatedIntakeG estimatedKcal
  }
`;
const CREATE = `mutation ($catId: ID!, $input: CreateFeedingRecordInput!) {
  createFeedingRecord(catId: $catId, input: $input) { record { ${FIELDS} } }
}`;
const UPDATE = `mutation ($catId: ID!, $id: ID!, $input: UpdateFeedingRecordInput!) {
  updateFeedingRecord(catId: $catId, id: $id, input: $input) { record { ${FIELDS} } }
}`;
const DELETE = `mutation ($catId: ID!, $id: ID!) {
  deleteFeedingRecord(catId: $catId, id: $id)
}`;
const READ = `query ($catId: ID!, $id: ID!) {
  feedingRecord(catId: $catId, id: $id) { id }
}`;

const execute = (query: string, variables?: Record<string, unknown>) =>
  executeGraphql(user, query, variables);

const create = (input: object, catId = "cat-1") =>
  execute(CREATE, { catId, input });

const logs = () =>
  db
    .select({
      recordId: recordChangeLogs.recordId,
      action: recordChangeLogs.action,
      userId: recordChangeLogs.userId,
    })
    .from(recordChangeLogs)
    .orderBy(asc(recordChangeLogs.createdAt));

/** 保存した行。ID と作成・編集の日時を除く */
async function savedRow(id: string) {
  const [record] = await db
    .select()
    .from(feedingRecords)
    .where(eq(feedingRecords.id, id));
  const items = await db
    .select()
    .from(feedingRecordItems)
    .where(eq(feedingRecordItems.feedingRecordId, id))
    .orderBy(asc(feedingRecordItems.sortOrder));
  const { id: _id, createdAt: _c, updatedAt: _u, ...values } = record;
  return {
    ...values,
    items: items.map(
      ({ id: _itemId, feedingRecordId: _recordId, ...item }) => item,
    ),
  };
}

describe("ごはんの記録の書き込み", () => {
  it("量った量の記録を追加すると、単位ごとの合計を計算し、変更の履歴が残る", async () => {
    const result = await create(STRICT);

    expect(result.errors).toBe(undefined);
    const { record } = result.data.createFeedingRecord;
    expect(record).toMatchObject({
      occurredDate: "2026-12-24",
      occurredTime: "07:05",
      mode: "STRICT",
      givenAmountRate: null,
      memo: "夕ごはん",
      totals: { intakeG: 39.5, intakeMl: 30, kcal: 156.1 },
    });
    expect(record.items).toEqual([
      {
        foodProductId: "food",
        foodProductName: "カリカリ",
        amountUnit: "G",
        foodProduct: { id: "food" },
        givenAmountG: 50,
        leftoverAmountG: 10.5,
        givenAmountLevel: null,
        leftoverLevel: null,
        baseAmount: null,
        estimatedIntakeG: 39.5,
        estimatedKcal: 150.1,
      },
      expect.objectContaining({ foodProductId: "soup", amountUnit: "ML" }),
    ]);
    expect(await logs()).toEqual([
      { recordId: record.id, action: "create", userId: "user-1" },
    ]);
  });

  it("段階の記録を追加すると、画面のフォームから保存したときと同じ値になる", async () => {
    const result = await create(APPROXIMATE);

    const { record } = result.data.createFeedingRecord;
    expect(record).toMatchObject({
      mode: "APPROXIMATE",
      givenAmountRate: 20,
      leftoverRate: 5,
      totals: { intakeG: 57, intakeMl: null, kcal: 216.6 },
      items: [
        {
          givenAmountG: null,
          givenAmountLevel: "MORE",
          leftoverLevel: "LITTLE",
          baseAmount: 50,
        },
      ],
    });
    const byForm = await createFeedingRecord(
      { id: "cat-1", householdId: "house-1" },
      feedingRecordScreenFormSchema.parse({
        occurredDate: "2026-12-24",
        occurredTime: "07:05",
        mode: "approximate",
        givenAmountRate: "20",
        leftoverRate: null,
        memo: "",
        items: [
          {
            foodProductId: "food",
            givenAmountG: null,
            leftoverAmountG: null,
            givenAmountLevel: "more",
            leftoverLevel: "little",
            baseAmount: "50",
          },
        ],
      }),
      userActor(user),
      TEST_D1,
    );
    expect(await savedRow(record.id)).toEqual(
      await savedRow("id" in byForm ? byForm.id : ""),
    );
  });

  it("編集では、指定した項目だけを変える。もともと使っている保管庫の商品は残せる", async () => {
    const target = { catId: "cat-1", id: "record-cat-1" };

    const memoCleared = await execute(UPDATE, {
      ...target,
      input: { memo: null },
    });
    expect(memoCleared.data.updateFeedingRecord.record).toMatchObject({
      occurredDate: "2026-11-01",
      memo: null,
      items: [{ foodProductId: "stored", givenAmountG: 50 }],
    });

    // 記録のしかたを変えるときは、明細をすべて置き換える
    const { mode, items } = APPROXIMATE;
    const replaced = await execute(UPDATE, {
      ...target,
      input: { mode, items },
    });
    expect(replaced.data.updateFeedingRecord.record).toMatchObject({
      occurredTime: "08:30",
      mode: "APPROXIMATE",
      givenAmountRate: 5,
      items: [{ foodProductId: "food", givenAmountG: null, baseAmount: 50 }],
    });
    expect((await logs()).map(({ action }) => action)).toEqual([
      "update",
      "update",
    ]);
  });

  it("基準量のない古い記録は、量を変えなければそのまま編集できる", async () => {
    await insertRecord("old", "cat-1", "2026-10-01T08:00:00Z", [
      {
        givenAmountG: null,
        leftoverAmountG: null,
        estimatedIntakeG: null,
        estimatedKcal: null,
        givenAmountLevel: "normal",
        leftoverLevel: "none",
      },
    ]);
    await db
      .update(feedingRecords)
      .set({ mode: "approximate" })
      .where(eq(feedingRecords.id, "old"));
    const target = { catId: "cat-1", id: "old" };

    const kept = await execute(UPDATE, { ...target, input: { memo: "追記" } });
    expect(kept.data.updateFeedingRecord.record).toMatchObject({
      memo: "追記",
      totals: null,
      items: [{ givenAmountLevel: "NORMAL", baseAmount: null }],
    });

    const changed = await execute(UPDATE, {
      ...target,
      input: {
        items: [
          {
            foodProductId: "food",
            givenAmountLevel: "LESS",
            leftoverLevel: "NONE",
          },
        ],
      },
    });
    expect(changed.errors?.[0].extensions.fieldErrors).toEqual({
      "items.0.baseAmount": ["基準量を入力してください"],
    });
  });

  it("削除すると、記録を読めなくなり、変更の履歴が残る", async () => {
    const target = { catId: "cat-1", id: "record-cat-1" };

    expect((await execute(DELETE, target)).data).toEqual({
      deleteFeedingRecord: "record-cat-1",
    });
    expect(errorCodeOf(await execute(READ, target))).toBe("NOT_FOUND");
    expect(errorCodeOf(await execute(DELETE, target))).toBe("NOT_FOUND");
    expect(await logs()).toEqual([
      { recordId: "record-cat-1", action: "delete", userId: "user-1" },
    ]);
  });

  it("入力のエラーは、画面と同じ文言を、明細の行と項目ごとに返す", async () => {
    const errorsOf = async (input: object) =>
      (await create(input)).errors?.[0].extensions;

    expect(
      await errorsOf({
        ...STRICT,
        occurredTime: "25:00",
        items: [
          { foodProductId: "food", givenAmountG: 10 },
          { foodProductId: "soup", givenAmountG: 10, leftoverAmountG: 20 },
        ],
      }),
    ).toEqual({
      code: "BAD_USER_INPUT",
      fieldErrors: {
        occurredTime: ["記録時刻の形式が正しくありません"],
        "items.0.leftoverAmountG": ["残した量を入力してください"],
        "items.1.leftoverAmountG": ["残した量は与えた量以下にしてください"],
      },
    });
    expect(await errorsOf({ ...STRICT, items: [] })).toMatchObject({
      fieldErrors: { items: ["商品を1つ以上追加してください"] },
    });
    // 別の家の商品は、存在しない商品と区別しない
    for (const foodProductId of ["others", "missing"]) {
      expect(
        await errorsOf({
          ...STRICT,
          items: [{ foodProductId, givenAmountG: 10, leftoverAmountG: 0 }],
        }),
      ).toEqual({
        code: "BAD_USER_INPUT",
        fieldErrors: { items: ["選択された商品が見つかりませんでした"] },
      });
    }
    expect(await logs()).toEqual([]);
  });

  it("複数のねこにまとめて記録できる。1 匹の失敗は、ほかのねこの記録に影響しない", async () => {
    await db.insert(cats).values({
      id: "cat-2",
      name: "みけ",
      sex: "female",
      householdId: "house-1",
    });
    await db.insert(feedingSchedules).values({
      id: "schedule",
      householdId: "house-1",
      time: "07:00",
    });
    await db.insert(notifications).values({
      kind: "feeding_time",
      householdId: "house-1",
      referenceId: "schedule",
      dedupeKey: "feeding",
      title: "ごはんの時間です",
      body: "",
      url: "/",
      dueAt: new Date("2026-11-02T07:00:00Z"),
    });

    const result = await execute(
      `mutation ($input: CreateFeedingRecordInput!) {
        tama: createFeedingRecord(catId: "cat-1", input: $input) { record { catId } }
        memorial: createFeedingRecord(catId: "memorial", input: $input) { record { catId } }
        mike: createFeedingRecord(catId: "cat-2", input: $input) { record { catId } }
      }`,
      { input: { ...STRICT, occurredDate: "2026-11-02" } },
    );

    expect(result.data).toEqual({
      tama: { record: { catId: "cat-1" } },
      memorial: null,
      mike: { record: { catId: "cat-2" } },
    });
    expect(result.errors).toHaveLength(1);
    expect(errorCodeOf(result)).toBe("FORBIDDEN");
    expect(await logs()).toHaveLength(2);
    expect(await db.select().from(notifications)).toMatchObject([
      { status: "done" },
    ]);
  });
});

describe("ごはんの記録の認可", () => {
  it("別の家の猫・別の猫の記録は、存在しないものと同じ応答にする", async () => {
    const attempts = (catId: string, id: string) =>
      Promise.all([
        execute(READ, { catId, id }),
        create(STRICT, catId),
        execute(UPDATE, { catId, id, input: { memo: "x" } }),
        execute(DELETE, { catId, id }),
      ]);

    const missing = await attempts("missing", "record-other");
    expect(missing.map(errorCodeOf)).toEqual(Array(4).fill("NOT_FOUND"));
    expect(await attempts("other", "record-other")).toEqual(missing);

    // 参照できる猫の ID に、別の家の記録の ID を組み合わせたとき
    const target = { catId: "cat-1", id: "record-other" };
    const mixed = await Promise.all([
      execute(READ, target),
      execute(UPDATE, { ...target, input: { memo: "x" } }),
      execute(DELETE, target),
    ]);
    expect(mixed.map(errorCodeOf)).toEqual(Array(3).fill("NOT_FOUND"));
    expect(await logs()).toEqual([]);
  });

  it("メモリーへ移した猫の記録は、読めるが書き込めない", async () => {
    const target = { catId: "memorial", id: "record-memorial" };

    expect((await execute(READ, target)).data).toEqual({
      feedingRecord: { id: "record-memorial" },
    });
    const results = await Promise.all([
      create(STRICT, "memorial"),
      execute(UPDATE, { ...target, input: { memo: "x" } }),
      execute(DELETE, target),
    ]);
    expect(results.map(errorCodeOf)).toEqual(Array(3).fill("FORBIDDEN"));
    expect(await logs()).toEqual([]);
  });

  it("前にほかの家にいたねこの記録では、商品の名前だけを返す", async () => {
    await insertRecord("moved", "cat-1", "2026-10-01T08:00:00Z", [
      { foodProductId: "others" },
    ]);

    const result = await execute(`{
      feedingRecord(catId: "cat-1", id: "moved") {
        items { foodProductId foodProductName foodProduct { id } }
      }
    }`);

    expect(result.data.feedingRecord.items).toEqual([
      { foodProductId: "others", foodProductName: "よその", foodProduct: null },
    ]);
  });
});

describe("ごはんの記録の読み取り", () => {
  it("グラフは、日ごとの合計を期間で絞って返す", async () => {
    await insertRecord("a", "cat-1", "2026-11-02T00:00:00Z", [{}]);
    await insertRecord("b", "cat-1", "2026-11-02T23:59:00Z", [
      {},
      { foodProductId: "soup", estimatedIntakeG: 30, estimatedKcal: 6 },
    ]);
    await insertRecord("c", "cat-1", "2026-11-03T00:00:00Z", [{}]);
    // 推定できない明細のある記録は含めない
    await insertRecord("d", "cat-1", "2026-11-02T12:00:00Z", [
      { estimatedIntakeG: null, estimatedKcal: null },
    ]);
    const chart = async (range = "") =>
      (
        await execute(`{ cat(id: "cat-1") {
          feedingChart${range} { date totals { intakeG intakeMl kcal } }
        } }`)
      ).data.cat.feedingChart;

    expect(await chart(`(from: "2026-11-02", to: "2026-11-02")`)).toEqual([
      {
        date: "2026-11-02",
        totals: { intakeG: 80, intakeMl: 30, kcal: 310 },
      },
    ]);
    expect((await chart()).map(({ date }: { date: string }) => date)).toEqual([
      "2026-11-01",
      "2026-11-02",
      "2026-11-03",
    ]);
  });

  it("グラフの期間の誤りを、引数ごとに返す", async () => {
    const errorsOf = async (range: string) =>
      (
        await execute(
          `{ cat(id: "cat-1") { feedingChart(${range}) { date } } }`,
        )
      ).errors?.[0].extensions.fieldErrors;

    expect(await errorsOf(`from: "2026-11-32"`)).toEqual({
      from: ["日付の形式が正しくありません"],
    });
    expect(await errorsOf(`from: "2026-11-02", to: "2026-11-01"`)).toEqual({
      to: ["from 以降の日付を指定してください"],
    });
  });

  it("最近与えた商品を、新しい順に重複なしで返す。保管庫の商品は含まない", async () => {
    await insertRecord("a", "cat-1", "2026-11-02T08:00:00Z", [
      { foodProductId: "soup" },
    ]);
    await insertRecord("b", "cat-1", "2026-11-03T08:00:00Z", [
      { foodProductId: "food" },
      { foodProductId: "soup" },
    ]);

    const result = await execute(`{ cats { recentFoodProducts { id } } }`);

    expect(result.data.cats).toEqual([
      { recentFoodProducts: [{ id: "food" }, { id: "soup" }] },
      { recentFoodProducts: [] },
    ]);
  });

  it("猫が増えても、D1 への往復は増えない", async () => {
    const LIST = `{
      cats {
        feedingRecords(first: 5) {
          totalCount
          edges { node {
            ${FIELDS} contributions { contributors { userName } }
          } }
        }
        feedingChart(from: "2026-12-01") { date }
        recentFoodProducts { id image { id } }
      }
    }`;
    await create(STRICT);
    queries.length = 0;
    const before = await execute(LIST);
    const queryCount = queries.length;
    expect(before.errors).toBe(undefined);

    for (const id of ["added-1", "added-2", "added-3"]) {
      await db
        .insert(cats)
        .values({ id, name: id, sex: "female", householdId: "house-1" });
      await create(STRICT, id);
      await create(APPROXIMATE, id);
    }
    queries.length = 0;
    const after = await execute(LIST);

    expect(after.data.cats).toHaveLength(5);
    expect(after.data.cats.at(0).feedingRecords.totalCount).toBe(2);
    expect(queries).toHaveLength(queryCount);
  });
});
