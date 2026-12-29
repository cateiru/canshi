// @vitest-environment node
import { eq } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  cats,
  feedingRecordItems,
  feedingRecords,
  foodProducts,
  notifications,
  recordChangeLogs,
} from "@/db/schema";
import { createTestDb, TEST_D1, type TestDb } from "@/db/testing/testDb";
import { feedingRecordScreenFormSchema } from "@/domain/feeding-records/schema";
import { insertHouseholds } from "@/features/graphql/testing/fixtures";
import { listRecentlyUsedFoodProductIds } from "@/infrastructure/feeding-records/queries";
import { createFeedingRecord, updateFeedingRecord } from "./mutations";

vi.mock("@/db/client", () => import("@/db/testing/testDb"));

// 登録・編集・削除そのものと、別の猫の記録を断ることは、presentation/graphql.test.ts で確かめる

const CAT = { id: "cat-1", householdId: "house-1" };
const ACTOR = { userId: "user-1", mcpClientId: null, apiTokenId: null };
const ARCHIVED_ERROR = {
  error:
    "選択された商品は保管庫にあります。保管庫から戻すか、別の商品を選んでください",
  field: "items",
};
const NOT_FOUND_ERROR = {
  error: "選択された商品が見つかりませんでした",
  field: "items",
};

let db: TestDb;

beforeEach(async () => {
  ({ db } = await createTestDb());
  await insertHouseholds(db);
  await db.insert(foodProducts).values(
    [
      ["food", "house-1"],
      ["kitten", "house-1"],
      ["other-food", "house-2"],
    ].map(([id, householdId]) => ({
      id,
      householdId,
      name: id,
      kcalPer100g: 380,
      packageAmountG: 500,
      nutritionType: "complete" as const,
      textureType: "dry" as const,
    })),
  );
  await db.insert(feedingRecords).values({
    id: "meal",
    catId: "cat-1",
    occurredAt: new Date("2026-09-20T19:00:00Z"),
  });
  await db.insert(feedingRecordItems).values({
    feedingRecordId: "meal",
    foodProductId: "food",
    givenAmountG: 20,
  });
});

function input(
  foodProductIds: string[],
  values: { occurredDate?: string; occurredTime?: string } = {},
) {
  return feedingRecordScreenFormSchema.parse({
    occurredDate: "2026-09-21",
    occurredTime: "07:30",
    ...values,
    mode: "strict",
    items: foodProductIds.map((foodProductId) => ({
      foodProductId,
      givenAmountG: 50,
      leftoverAmountG: 0,
    })),
  });
}

const create = (data: ReturnType<typeof input>) =>
  createFeedingRecord(CAT, data, ACTOR, TEST_D1);
const update = (data: ReturnType<typeof input>) =>
  updateFeedingRecord(CAT, "meal", data, ACTOR, TEST_D1);

/** 保存できるかを確かめてから書き込むまでの間に、`change` が起きたことにする */
function beforeWrite(change: () => Promise<unknown>) {
  const batch = db.batch.bind(db);
  vi.spyOn(db, "batch").mockImplementationOnce(async (statements) => {
    await change();
    return batch(statements);
  });
}

const setArchivedAt = (id: string, archivedAt: Date | null) =>
  db.update(foodProducts).set({ archivedAt }).where(eq(foodProducts.id, id));

const moveCat = (householdId: string) =>
  db.update(cats).set({ householdId }).where(eq(cats.id, "cat-1"));

const itemRows = () =>
  db.select().from(feedingRecordItems).orderBy(feedingRecordItems.sortOrder);

/** `run` の前後で、記録・明細・変更の履歴・通知が変わらないことを確かめる */
async function expectUnchangedBy(run: () => Promise<void>) {
  const read = async () => ({
    records: await db
      .select({
        id: feedingRecords.id,
        occurredAt: feedingRecords.occurredAt,
        updatedAt: feedingRecords.updatedAt,
      })
      .from(feedingRecords),
    items: await itemRows(),
    logs: await db.select().from(recordChangeLogs),
    notifications: await db.select().from(notifications),
  });
  const before = await read();
  await run();
  expect(await read()).toEqual(before);
}

describe("選べる商品", () => {
  it("猫の家の商品だけを使える。記録がもともと使っていても、別の家の商品では保存し直せない", async () => {
    await db.update(feedingRecordItems).set({ foodProductId: "other-food" });

    await expectUnchangedBy(async () => {
      expect(await create(input(["other-food"]))).toEqual(NOT_FOUND_ERROR);
      expect(await update(input(["other-food"]))).toEqual(NOT_FOUND_ERROR);
    });
    // 最近与えた商品にも、猫の家の商品だけを出す
    const recent = async () =>
      (await listRecentlyUsedFoodProductIds(["cat-1"], TEST_D1)).get("cat-1");
    expect(await recent()).toBeUndefined();

    expect(await update(input(["food"]))).toEqual({ id: "meal" });
    expect(await recent()).toEqual(["food"]);
  });

  it("保管庫の商品は、記録がもともと使っているものだけを残せる", async () => {
    await setArchivedAt("food", new Date("2026-09-20"));
    await setArchivedAt("kitten", new Date("2026-09-20"));

    await expectUnchangedBy(async () => {
      expect(await create(input(["food"]))).toEqual(ARCHIVED_ERROR);
      expect(await update(input(["food", "kitten"]))).toEqual(ARCHIVED_ERROR);
    });

    await setArchivedAt("kitten", null);
    expect(await update(input(["food", "kitten"]))).toEqual({ id: "meal" });
    // 古い明細は残らない
    expect(await itemRows()).toMatchObject([
      { foodProductId: "food", givenAmountG: 50 },
      { foodProductId: "kitten", givenAmountG: 50 },
    ]);
  });
});

describe("確かめてから保存するまでの間に変わった場合", () => {
  it("商品が保管庫へ移されたら、何も書き込まずに断る", async () => {
    const archive = () => setArchivedAt("kitten", new Date("2026-09-21"));

    await expectUnchangedBy(async () => {
      beforeWrite(archive);
      expect(await create(input(["kitten"]))).toEqual(ARCHIVED_ERROR);
      await setArchivedAt("kitten", null);
      beforeWrite(archive);
      expect(await update(input(["food", "kitten"]))).toEqual(ARCHIVED_ERROR);
    });
  });

  it("猫の家が変わったら、何も書き込まずに断る", async () => {
    const error = {
      error:
        "ねこの家が変わったため保存できませんでした。もう一度やり直してください",
    };

    await expectUnchangedBy(async () => {
      beforeWrite(() => moveCat("house-2"));
      expect(await create(input(["food"]))).toEqual(error);
      await moveCat("house-1");
      beforeWrite(() => moveCat("house-2"));
      expect(await update(input(["food"]))).toEqual(error);
    });
  });

  it("記録が削除されたら、明細も通知も書き換えない", async () => {
    vi.useFakeTimers({ toFake: ["Date"], now: NOW });
    await addNotification("time", { householdId: "house-1" });

    await expectUnchangedBy(async () => {
      beforeWrite(() =>
        db
          .update(feedingRecords)
          .set({ deletedAt: new Date() })
          .where(eq(feedingRecords.id, "meal")),
      );
      expect(await update(input(["food"]))).toHaveProperty("error");
    });
  });
});

/** 日本時間 2026-09-21 07:30 */
const NOW = new Date("2026-09-20T22:30:00Z");

async function addNotification(
  id: string,
  target: { catId: string } | { householdId: string },
  kind:
    | "feeding_time"
    | "feeding_not_recorded"
    | "weight_measurement" = "feeding_time",
  status: "pending" | "snoozed" | "dismissed" = "pending",
) {
  await db.insert(notifications).values({
    id,
    ...target,
    kind,
    dedupeKey: id,
    title: "タイトル",
    body: "本文",
    url: "/",
    dueAt: new Date("2026-09-21T07:00:00Z"),
    status,
  });
}

afterEach(() => {
  vi.useRealTimers();
});

describe("ごはんの通知", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"], now: NOW });
  });

  async function statuses() {
    const rows = await db.select().from(notifications);
    return Object.fromEntries(rows.map(({ id, status }) => [id, status]));
  }

  it("記録した猫の家の、未対応のごはんの通知だけを完了にする", async () => {
    const home = { householdId: "house-1" };
    await addNotification("time", home);
    await addNotification("reminder", home, "feeding_not_recorded", "snoozed");
    await addNotification("dismissed", home, "feeding_time", "dismissed");
    await addNotification("weight", { catId: "cat-1" }, "weight_measurement");
    await addNotification("other-household", { householdId: "house-2" });

    expect(await create(input(["food"]))).toHaveProperty("id");

    expect(await statuses()).toEqual({
      time: "done",
      reminder: "done",
      dismissed: "dismissed",
      weight: "pending",
      "other-household": "pending",
    });
  });

  it("先の日時の記録では完了にせず、日時を今以前に直したときに完了にする", async () => {
    await addNotification("time", { householdId: "house-1" });

    // 日本時間 07:30 に、08:00 の記録を入力する
    expect(await update(input(["food"], { occurredTime: "08:00" }))).toEqual({
      id: "meal",
    });
    expect(await statuses()).toEqual({ time: "pending" });

    await update(input(["food"], { occurredTime: "07:30" }));
    expect(await statuses()).toEqual({ time: "done" });
  });

  it("日時を変えずに量などだけを直しても、完了にしない", async () => {
    await addNotification("time", { householdId: "house-1" });

    // 前日の記録の量を直す
    await update(
      input(["food"], { occurredDate: "2026-09-20", occurredTime: "19:00" }),
    );

    expect(await itemRows()).toMatchObject([{ givenAmountG: 50 }]);
    expect(await statuses()).toEqual({ time: "pending" });
  });
});
