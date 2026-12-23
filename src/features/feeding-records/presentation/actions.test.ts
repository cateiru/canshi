// @vitest-environment node
import { eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/sql-js";
import { migrate } from "drizzle-orm/sql-js/migrator";
import initSqlJs from "sql.js";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { getDb } from "@/db/client";
import {
  cats,
  feedingRecordItems,
  feedingRecords,
  foodProducts,
  households,
  notifications,
} from "@/db/schema";

/** 記録を操作した人（履歴の確認以外では中身を問わない） */
const actor = { userId: "user-1", mcpClientId: null, apiTokenId: null };

// `src/features/symptoms/actions.test.ts` と同様に、`getDb` をテスト用の sql.js に差し替え、
// D1 専用の `db.batch` は順番に実行するだけの簡易実装で補う
let db: ReturnType<typeof getDb>;
vi.mock("@/db/client", () => ({
  getDb: () => db,
}));
// Next.js の redirect と同じく例外を投げ、以降の処理を止める
vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    throw new Error(`REDIRECT:${url}`);
  },
}));
// 猫の家による認可はこのテストの対象外のため、常に許可して猫をそのまま返す
vi.mock("@/features/auth/presentation/session", () => {
  const requireCatAccess = async (catId: string) => {
    const [cat] = await db.select().from(cats).where(eq(cats.id, catId));
    return { user: { id: "user-1" }, cat };
  };
  return { requireCatAccess, requireWritableCatAccess: requireCatAccess };
});

const { createFeedingRecordRepository } = await import(
  "../infrastructure/feedingRecordRepository"
);
const {
  createFeedingRecordAction,
  deleteFeedingRecordAction,
  updateFeedingRecordAction,
} = await import("./actions");

beforeEach(async () => {
  const SQL = await initSqlJs();
  const raw = drizzle(new SQL.Database());
  await migrate(raw, { migrationsFolder: "./drizzle" });
  db = raw as unknown as ReturnType<typeof getDb>;
  // biome-ignore lint/suspicious/noExplicitAny: テスト用に D1 の batch を簡易実装する
  (db as any).batch = async (statements: PromiseLike<unknown>[]) => {
    const results: unknown[] = [];
    for (const statement of statements) {
      results.push(await statement);
    }
    return results;
  };

  await db.insert(cats).values([
    { id: "tama", name: "たま", sex: "female" },
    { id: "kuro", name: "クロ", sex: "male" },
  ]);
  await db.insert(foodProducts).values({
    id: "food",
    name: "カリカリ",
    kcalPer100g: 380,
    packageAmountG: 500,
    nutritionType: "complete",
    textureType: "dry",
  });
  await db.insert(feedingRecords).values([
    { id: "tama-meal", catId: "tama", occurredAt: new Date() },
    { id: "kuro-meal", catId: "kuro", occurredAt: new Date() },
  ]);
  await db.insert(feedingRecordItems).values([
    { feedingRecordId: "tama-meal", foodProductId: "food", givenAmountG: 30 },
    { feedingRecordId: "kuro-meal", foodProductId: "food", givenAmountG: 40 },
  ]);
});

async function itemsOf(feedingRecordId: string) {
  return db
    .select()
    .from(feedingRecordItems)
    .where(eq(feedingRecordItems.feedingRecordId, feedingRecordId));
}

describe("deleteFeedingRecordAction", () => {
  it("記録を論理削除し、明細は残す", async () => {
    await expect(
      deleteFeedingRecordAction("tama", "tama-meal"),
    ).rejects.toThrow("REDIRECT:/cats/tama/feeding-records");

    expect(await itemsOf("tama-meal")).toHaveLength(1);
    const [record] = await db
      .select()
      .from(feedingRecords)
      .where(eq(feedingRecords.id, "tama-meal"));
    expect(record.deletedAt).toBeInstanceOf(Date);
  });

  it("別の猫の記録 ID を渡しても、記録も明細も削除しない", async () => {
    // 認可を通過する自分の猫（tama）の catId と、別の猫の記録 ID を組み合わせる
    await expect(
      deleteFeedingRecordAction("tama", "kuro-meal"),
    ).rejects.toThrow("REDIRECT:/cats/tama/feeding-records");

    expect(await itemsOf("kuro-meal")).toHaveLength(1);
    expect(
      await db
        .select()
        .from(feedingRecords)
        .where(eq(feedingRecords.id, "kuro-meal")),
    ).toHaveLength(1);
  });
});

describe("createFeedingRecordAction・updateFeedingRecordAction のごはんの通知", () => {
  beforeEach(async () => {
    // 日本時間 2026-09-21 07:30
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-09-20T22:30:00.000Z"));
    await db.insert(households).values({ id: "home", name: "おうち" });
    await db.update(cats).set({ householdId: "home" });
    await db.update(foodProducts).set({ householdId: "home" });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  function strictForm(occurredTime = "07:30") {
    const formData = new FormData();
    formData.set("occurredDate", "2026-09-21");
    formData.set("occurredTime", occurredTime);
    formData.set("mode", "strict");
    formData.set("items.0.foodProductId", "food");
    formData.set("items.0.givenAmountG", "30");
    formData.set("items.0.leftoverAmountG", "0");
    return formData;
  }

  async function addNotification(
    id: string,
    target: { catId: string } | { householdId: string },
    kind: "feeding_time" | "feeding_not_recorded" | "weight_measurement",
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
      dueAt: new Date("2026-09-21T07:00:00.000Z"),
      status,
    });
  }

  async function statusOf(id: string) {
    const [row] = await db
      .select({ status: notifications.status })
      .from(notifications)
      .where(eq(notifications.id, id));
    return row.status;
  }

  it("記録した猫の家の未対応のごはんの通知だけを完了にする", async () => {
    await db.insert(households).values({ id: "next-door", name: "となり" });
    const home = { householdId: "home" };
    await addNotification("time", home, "feeding_time");
    await addNotification("reminder", home, "feeding_not_recorded", "snoozed");
    await addNotification("dismissed", home, "feeding_time", "dismissed");
    await addNotification("weight", { catId: "tama" }, "weight_measurement");
    await addNotification(
      "other-household",
      { householdId: "next-door" },
      "feeding_time",
    );

    const result = await createFeedingRecordAction("tama", {}, strictForm());
    expect(result).toEqual({ redirectTo: "/cats/tama/feeding-records" });

    expect(await statusOf("time")).toBe("done");
    expect(await statusOf("reminder")).toBe("done");
    // 対応済みの通知・ほかの種類の通知・ほかの家の通知はそのまま
    expect(await statusOf("dismissed")).toBe("dismissed");
    expect(await statusOf("weight")).toBe("pending");
    expect(await statusOf("other-household")).toBe("pending");
  });

  it("先の日時で入力した記録では、ごはんの通知を完了にしない", async () => {
    await addNotification("time", { householdId: "home" }, "feeding_time");

    // 日本時間 07:30 に、08:00 の記録を入力する
    const result = await createFeedingRecordAction(
      "tama",
      {},
      strictForm("08:00"),
    );
    expect(result).toEqual({ redirectTo: "/cats/tama/feeding-records" });

    expect(await statusOf("time")).toBe("pending");
  });

  it("記録の日時を先の日時から今以前に直したら、ごはんの通知を完了にする", async () => {
    // 日本時間 07:30 の時点で、先の日時（08:00）の記録がある
    await db
      .update(feedingRecords)
      .set({ occurredAt: new Date("2026-09-21T08:00:00.000Z") })
      .where(eq(feedingRecords.id, "tama-meal"));
    await addNotification("time", { householdId: "home" }, "feeding_time");

    const result = await updateFeedingRecordAction(
      "tama",
      "tama-meal",
      {},
      strictForm("07:30"),
    );
    expect(result).toEqual({ redirectTo: "/cats/tama/feeding-records" });

    expect(await statusOf("time")).toBe("done");
  });

  it("確認の後に記録が論理削除された場合は、明細も通知も書き換えない", async () => {
    await addNotification("time", { householdId: "home" }, "feeding_time");
    // 保存前の確認（`findOccurredAtForCat`）の後、更新の batch より先に別の端末から削除された状態
    await db
      .update(feedingRecords)
      .set({ deletedAt: new Date() })
      .where(eq(feedingRecords.id, "tama-meal"));

    const updated =
      await createFeedingRecordRepository().updateWhileCatInHousehold(
        "tama",
        "home",
        "tama-meal",
        {
          occurredAt: new Date("2026-09-21T07:30:00.000Z"),
          mode: "strict",
          givenAmountRate: null,
          leftoverRate: null,
          memo: null,
          items: [
            {
              foodProductId: "food",
              givenAmountG: 50,
              leftoverAmountG: 0,
              estimatedIntakeG: 50,
              estimatedKcal: 190,
              givenAmountLevel: null,
              leftoverLevel: null,
              baseAmount: null,
              sortOrder: 0,
            },
          ],
        },
        true,
        actor,
      );

    expect(updated).toBe(false);
    expect(
      (await itemsOf("tama-meal")).map((item) => item.givenAmountG),
    ).toEqual([30]);
    expect(await statusOf("time")).toBe("pending");
  });

  it("記録の日時を変えずに量などだけを直しても、ごはんの通知は完了にしない", async () => {
    // 前日の記録を直す
    await db
      .update(feedingRecords)
      .set({ occurredAt: new Date("2026-09-20T19:00:00.000Z") })
      .where(eq(feedingRecords.id, "tama-meal"));
    await addNotification("time", { householdId: "home" }, "feeding_time");

    const formData = strictForm("19:00");
    formData.set("occurredDate", "2026-09-20");
    const result = await updateFeedingRecordAction(
      "tama",
      "tama-meal",
      {},
      formData,
    );
    expect(result).toEqual({ redirectTo: "/cats/tama/feeding-records" });

    expect(await statusOf("time")).toBe("pending");
  });

  async function memoOf(id: string) {
    const [record] = await db
      .select({ memo: feedingRecords.memo })
      .from(feedingRecords)
      .where(eq(feedingRecords.id, id));
    return record.memo;
  }

  it("備考を保存し、編集で書き換え・空にできる", async () => {
    const formData = strictForm();
    formData.set("memo", "  半分ほど残して後で食べた  ");
    expect(await createFeedingRecordAction("tama", {}, formData)).toEqual({
      redirectTo: "/cats/tama/feeding-records",
    });
    const [created] = await db
      .select({ id: feedingRecords.id, memo: feedingRecords.memo })
      .from(feedingRecords)
      .where(eq(feedingRecords.memo, "半分ほど残して後で食べた"));
    expect(created).toBeDefined();
    expect(await itemsOf(created.id)).toHaveLength(1);

    formData.set("memo", "ふやかしてあげた");
    await updateFeedingRecordAction("tama", created.id, {}, formData);
    expect(await memoOf(created.id)).toBe("ふやかしてあげた");

    formData.set("memo", "");
    await updateFeedingRecordAction("tama", created.id, {}, formData);
    expect(await memoOf(created.id)).toBeNull();
  });

  it("備考が500文字を超えると保存しない", async () => {
    const formData = strictForm();
    formData.set("memo", "あ".repeat(501));
    expect(
      await updateFeedingRecordAction("tama", "tama-meal", {}, formData),
    ).toEqual({
      fieldErrors: { memo: ["備考は500文字以内で入力してください"] },
    });
    expect(await memoOf("tama-meal")).toBeNull();
  });

  function approximateForm(baseAmount: string) {
    const formData = new FormData();
    formData.set("occurredDate", "2026-09-21");
    formData.set("occurredTime", "07:30");
    formData.set("mode", "approximate");
    formData.set("givenAmountRate", "10");
    formData.set("leftoverRate", "20");
    formData.set("items.0.foodProductId", "food");
    formData.set("items.0.givenAmountLevel", "more");
    formData.set("items.0.leftoverLevel", "little");
    formData.set("items.0.baseAmount", baseAmount);
    return formData;
  }

  it("あいまいモードは、基準量と増減率から食べた量とカロリーを計算して保存する", async () => {
    await updateFeedingRecordAction(
      "tama",
      "tama-meal",
      {},
      approximateForm("50"),
    );

    const [record] = await db
      .select()
      .from(feedingRecords)
      .where(eq(feedingRecords.id, "tama-meal"));
    expect(record).toMatchObject({
      mode: "approximate",
      givenAmountRate: 10,
      leftoverRate: 20,
    });
    const [product] = await db.select().from(foodProducts);
    // 与えた量 55g のうち 11g を残した
    expect(await itemsOf("tama-meal")).toMatchObject([
      {
        givenAmountG: null,
        leftoverAmountG: null,
        givenAmountLevel: "more",
        leftoverLevel: "little",
        baseAmount: 50,
        estimatedIntakeG: 44,
        estimatedKcal: (44 * product.kcalPer100g) / 100,
      },
    ]);
  });

  it("あいまいモードで基準量が空なら保存せず、その商品のエラーにする", async () => {
    expect(
      await createFeedingRecordAction("tama", {}, approximateForm("")),
    ).toEqual({
      fieldErrors: {
        itemErrors: [{ baseAmount: ["基準量を入力してください"] }],
      },
    });
  });
});
