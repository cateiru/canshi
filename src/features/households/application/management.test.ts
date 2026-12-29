// @vitest-environment node

import { and, eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/sql-js";
import { migrate } from "drizzle-orm/sql-js/migrator";
import initSqlJs from "sql.js";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { getDb } from "@/db/client";
import {
  cats,
  expenseRecordCats,
  expenseRecords,
  feedingPresetItems,
  feedingPresets,
  feedingSchedules,
  foodProducts,
  householdInvitations,
  householdMembers,
  households,
  mediaAssets,
  memoLabels,
  notifications,
  pushDeliveries,
  pushSubscriptions,
  recordChangeLogs,
  recordExports,
  users,
} from "@/db/schema";
import { TEST_D1 } from "@/db/testing/testDb";
import { HOUSEHOLD_HAS_CATS_MESSAGE } from "@/domain/households/labels";
import type { MediaEnv } from "@/features/media/infrastructure/storage";
import {
  createHousehold,
  deleteHousehold,
  leaveHousehold,
  removeHouseholdMember,
  renameHousehold,
} from "./management";

// `src/features/notifications/queries.test.ts` と同様に `getDb` をテスト用の sql.js に差し替える
let db: ReturnType<typeof getDb>;
vi.mock("@/db/client", () => ({
  getDb: () => db,
}));

// 家の削除で消す画像を確かめるため、R2 の代わりに Map を使う
const objects = new Map<string, true>();
const bucket = {
  delete: vi.fn(async (keys: string | string[]) => {
    for (const key of Array.isArray(keys) ? keys : [keys]) {
      objects.delete(key);
    }
  }),
};
const ENV = { DB: TEST_D1, MEDIA_BUCKET: bucket } as unknown as MediaEnv;

beforeEach(async () => {
  const SQL = await initSqlJs();
  const sqlite = new SQL.Database();
  db = drizzle(sqlite) as unknown as ReturnType<typeof getDb>;
  await migrate(db as unknown as ReturnType<typeof drizzle>, {
    migrationsFolder: "./drizzle",
  });
  // D1 と同じく外部キー制約を有効にし、家を削除するときに参照されたままの行があると失敗させる
  sqlite.run("PRAGMA foreign_keys = ON");
  // sql.js は `db.batch`（D1 専用）を持たないため、順番に実行するだけの簡易実装で補う
  // biome-ignore lint/suspicious/noExplicitAny: テスト用に D1 の batch を簡易実装する
  (db as any).batch = async (statements: PromiseLike<unknown>[]) => {
    const results: unknown[] = [];
    for (const statement of statements) {
      results.push(await statement);
    }
    return results;
  };
  await db.insert(users).values([
    { id: "owner", name: "オーナー" },
    { id: "member", name: "家族" },
    { id: "other-owner", name: "別の家の人" },
  ]);
  await db.insert(households).values([
    { id: "home", name: "わが家" },
    { id: "other", name: "別の家" },
  ]);
  await db.insert(householdMembers).values([
    { householdId: "home", userId: "owner", role: "owner" },
    { householdId: "home", userId: "member" },
    { householdId: "other", userId: "other-owner", role: "owner" },
  ]);
});

async function getHouseholdName(id: string) {
  const [row] = await db
    .select({ name: households.name })
    .from(households)
    .where(eq(households.id, id));
  return row?.name;
}

async function getMemberIds(householdId: string) {
  const rows = await db
    .select({ userId: householdMembers.userId })
    .from(householdMembers)
    .where(eq(householdMembers.householdId, householdId));
  return rows.map((row) => row.userId).sort();
}

describe("createHousehold", () => {
  it("家を作成し、作成したユーザーをオーナーにする", async () => {
    const { householdId } = await createHousehold(
      "member",
      "ねこの家",
      TEST_D1,
    );

    expect(await getHouseholdName(householdId)).toBe("ねこの家");
    const members = await db
      .select({ userId: householdMembers.userId, role: householdMembers.role })
      .from(householdMembers)
      .where(eq(householdMembers.householdId, householdId));
    expect(members).toEqual([{ userId: "member", role: "owner" }]);
  });

  it("すでに家に所属していても、別の家を作成できる", async () => {
    const { householdId } = await createHousehold("owner", "別宅", TEST_D1);

    expect(householdId).not.toBe("home");
    expect(await getMemberIds("home")).toEqual(["member", "owner"]);
    expect(await getMemberIds(householdId)).toEqual(["owner"]);
  });

  it("家とオーナーの追加は、1 つの batch（トランザクション）で行う", async () => {
    const batch = vi.spyOn(db, "batch");
    await createHousehold("member", "ねこの家", TEST_D1);
    expect(batch).toHaveBeenCalledTimes(1);
  });
});

describe("renameHousehold", () => {
  it("オーナーは家の名前を変えられる", async () => {
    expect(await renameHousehold("home", "owner", "ねこの家", TEST_D1)).toEqual(
      {
        ok: true,
      },
    );
    expect(await getHouseholdName("home")).toBe("ねこの家");
  });

  it("オーナー以外のメンバー・別の家のオーナーは変えられない", async () => {
    expect((await renameHousehold("home", "member", "変更", TEST_D1)).ok).toBe(
      false,
    );
    expect(
      (await renameHousehold("home", "other-owner", "変更", TEST_D1)).ok,
    ).toBe(false);
    expect(await getHouseholdName("home")).toBe("わが家");
  });
});

describe("removeHouseholdMember", () => {
  it("オーナーはメンバーを家から外せる", async () => {
    expect(
      await removeHouseholdMember("home", "owner", "member", TEST_D1),
    ).toEqual({
      ok: true,
    });
    expect(await getMemberIds("home")).toEqual(["owner"]);
  });

  it("オーナー以外は外せず、オーナー自身も外せない", async () => {
    expect(
      (await removeHouseholdMember("home", "member", "member", TEST_D1)).ok,
    ).toBe(false);
    expect(
      (await removeHouseholdMember("home", "member", "owner", TEST_D1)).ok,
    ).toBe(false);
    expect(
      (await removeHouseholdMember("home", "owner", "owner", TEST_D1)).ok,
    ).toBe(false);
    // 別の家のオーナーは、この家のメンバーを外せない
    expect(
      (await removeHouseholdMember("home", "other-owner", "member", TEST_D1))
        .ok,
    ).toBe(false);
    expect(await getMemberIds("home")).toEqual(["member", "owner"]);
  });

  it("別の家のメンバーは外せない", async () => {
    await db
      .insert(householdMembers)
      .values({ householdId: "other", userId: "member" });

    expect(
      (await removeHouseholdMember("home", "owner", "other-owner", TEST_D1)).ok,
    ).toBe(false);
    expect(await getMemberIds("other")).toEqual(["member", "other-owner"]);
  });
});

describe("leaveHousehold", () => {
  it("メンバーは家から抜けられる", async () => {
    expect(await leaveHousehold("home", "member", TEST_D1)).toEqual({
      ok: true,
    });
    expect(await getMemberIds("home")).toEqual(["owner"]);
  });

  it("オーナーは抜けられない", async () => {
    expect((await leaveHousehold("home", "owner", TEST_D1)).ok).toBe(false);
    const owners = await db
      .select({ userId: householdMembers.userId })
      .from(householdMembers)
      .where(
        and(
          eq(householdMembers.householdId, "home"),
          eq(householdMembers.role, "owner"),
        ),
      );
    expect(owners).toEqual([{ userId: "owner" }]);
  });

  it("所属していない家からは抜けられない", async () => {
    expect((await leaveHousehold("other", "member", TEST_D1)).ok).toBe(false);
  });
});

describe("deleteHousehold", () => {
  /** 家に属するデータを、削除の対象になるテーブルすべてに 1 件ずつ入れる */
  async function seedHouseholdData(householdId: string) {
    await db.insert(expenseRecords).values({
      id: `${householdId}-expense`,
      householdId,
      spentAt: new Date("2024-06-01T00:00:00Z"),
      amountYen: 1000,
      category: "food",
    });
    await db.insert(recordChangeLogs).values({
      recordType: "expense",
      recordId: `${householdId}-expense`,
      action: "create",
      userId: "owner",
    });
    await db.insert(foodProducts).values({
      id: `${householdId}-food`,
      householdId,
      name: "カリカリ",
      manufacturer: "",
      kcalPer100g: 350,
      packageAmountG: 500,
      nutritionType: "complete",
      textureType: "dry",
    });
    await db.insert(feedingPresets).values({
      id: `${householdId}-preset`,
      householdId,
      name: "朝ごはん",
    });
    await db.insert(feedingPresetItems).values({
      presetId: `${householdId}-preset`,
      foodProductId: `${householdId}-food`,
      givenAmountG: 20,
    });
    await db
      .insert(feedingSchedules)
      .values({ id: `${householdId}-schedule`, householdId, time: "07:00" });
    await db.insert(memoLabels).values({ householdId, name: "お手入れ" });
    await db.insert(householdInvitations).values({
      householdId,
      tokenHash: `${householdId}-token`,
      createdByUserId: "owner",
      expiresAt: new Date("2099-01-01T00:00:00Z"),
    });
    await db.insert(notifications).values({
      id: `${householdId}-notification`,
      householdId,
      kind: "feeding_time",
      dedupeKey: `${householdId}-feeding`,
      title: "ごはんの時間です",
      body: "",
      url: "/cats",
      dueAt: new Date("2024-06-01T00:00:00Z"),
    });
    await db.insert(pushDeliveries).values({
      notificationId: `${householdId}-notification`,
      subscriptionId: "subscription",
    });
    await db.insert(recordExports).values({
      id: `${householdId}-export`,
      householdId,
      requestedByUserId: "owner",
      recordTypes: ["expense"],
      status: "completed",
      objectKey: `record_exports/${householdId}-export.zip`,
      sizeBytes: 100,
    });
  }

  async function countRows(householdId: string) {
    const count = async (rows: Promise<unknown[]>) => (await rows).length;
    return {
      households: await count(
        db.select().from(households).where(eq(households.id, householdId)),
      ),
      members: (await getMemberIds(householdId)).length,
      expenses: await count(
        db
          .select()
          .from(expenseRecords)
          .where(eq(expenseRecords.householdId, householdId)),
      ),
      changeLogs: await count(
        db
          .select()
          .from(recordChangeLogs)
          .where(eq(recordChangeLogs.recordId, `${householdId}-expense`)),
      ),
      foodProducts: await count(
        db
          .select()
          .from(foodProducts)
          .where(eq(foodProducts.householdId, householdId)),
      ),
      presets: await count(
        db
          .select()
          .from(feedingPresets)
          .where(eq(feedingPresets.householdId, householdId)),
      ),
      presetItems: await count(
        db
          .select()
          .from(feedingPresetItems)
          .where(eq(feedingPresetItems.presetId, `${householdId}-preset`)),
      ),
      schedules: await count(
        db
          .select()
          .from(feedingSchedules)
          .where(eq(feedingSchedules.householdId, householdId)),
      ),
      memoLabels: await count(
        db
          .select()
          .from(memoLabels)
          .where(eq(memoLabels.householdId, householdId)),
      ),
      invitations: await count(
        db
          .select()
          .from(householdInvitations)
          .where(eq(householdInvitations.householdId, householdId)),
      ),
      notifications: await count(
        db
          .select()
          .from(notifications)
          .where(eq(notifications.householdId, householdId)),
      ),
      pushDeliveries: await count(
        db
          .select()
          .from(pushDeliveries)
          .where(
            eq(pushDeliveries.notificationId, `${householdId}-notification`),
          ),
      ),
      recordExports: await count(
        db
          .select()
          .from(recordExports)
          .where(eq(recordExports.householdId, householdId)),
      ),
    };
  }

  const SEEDED = {
    households: 1,
    members: 2,
    expenses: 1,
    changeLogs: 1,
    foodProducts: 1,
    presets: 1,
    presetItems: 1,
    schedules: 1,
    memoLabels: 1,
    invitations: 1,
    notifications: 1,
    pushDeliveries: 1,
    recordExports: 1,
  };

  beforeEach(async () => {
    await db.insert(pushSubscriptions).values({
      id: "subscription",
      userId: "member",
      endpoint: "https://push.example.com/1",
      p256dh: "p256dh",
      auth: "auth",
    });
    await db.insert(householdInvitations).values({
      householdId: "other",
      tokenHash: "other-token",
      createdByUserId: "other-owner",
      expiresAt: new Date("2099-01-01T00:00:00Z"),
    });
    await seedHouseholdData("home");
  });

  describe("画像", () => {
    /** `media_assets` の行と、R2 の元データ・サムネイルのオブジェクトを作る */
    async function seedMedia(id: string, recordType: string, recordId: string) {
      const objectKey = `${recordType}/${recordId}/${id}`;
      await db.insert(mediaAssets).values({
        id,
        recordType,
        recordId,
        objectKey,
        thumbnailObjectKey: `${objectKey}-thumb`,
        mimeType: "image/jpeg",
      });
      objects.set(objectKey, true);
      objects.set(`${objectKey}-thumb`, true);
    }

    async function mediaIds() {
      const rows = await db.select({ id: mediaAssets.id }).from(mediaAssets);
      return rows.map(({ id }) => id).sort();
    }

    beforeEach(async () => {
      objects.clear();
      bucket.delete.mockClear();
      // 論理削除した支出の画像も、家の削除で消す
      await db.insert(expenseRecords).values({
        id: "home-deleted-expense",
        householdId: "home",
        spentAt: new Date("2024-06-01T00:00:00Z"),
        amountYen: 500,
        category: "food",
        deletedAt: new Date("2024-06-02T00:00:00Z"),
      });
      // ほかの家のごはん商品・支出の画像は消さない
      await db.insert(expenseRecords).values({
        id: "other-expense",
        householdId: "other",
        spentAt: new Date("2024-06-01T00:00:00Z"),
        amountYen: 1000,
        category: "food",
      });
      await db.insert(foodProducts).values({
        id: "other-food",
        householdId: "other",
        name: "カリカリ",
        manufacturer: "",
        kcalPer100g: 350,
        packageAmountG: 500,
        nutritionType: "complete",
        textureType: "dry",
      });
      await seedMedia("home-food-image", "food_product", "home-food");
      await seedMedia("home-expense-image", "expense", "home-expense");
      await seedMedia(
        "home-deleted-expense-image",
        "expense",
        "home-deleted-expense",
      );
      await seedMedia("other-food-image", "food_product", "other-food");
      await seedMedia("other-expense-image", "expense", "other-expense");
      // 家のごはん商品は共通のごはん商品から追加したもの、という想定。共通のごはん商品の画像は
      // 家の商品とは別の行・オブジェクトで、家を削除しても消さない
      await seedMedia("catalog-image", "catalog_food_product", "catalog-food");
      // 記録の出力の zip
      objects.set("record_exports/home-export.zip", true);
    });

    const KEPT = [
      "catalog-image",
      "other-expense-image",
      "other-food-image",
    ].sort();
    const ALL = [
      ...KEPT,
      "home-deleted-expense-image",
      "home-expense-image",
      "home-food-image",
    ].sort();

    it("家のごはん商品・支出の画像と記録の出力の zip を、R2 と DB の両方から削除する", async () => {
      expect(await deleteHousehold("home", "owner", ENV)).toEqual({ ok: true });

      expect(await mediaIds()).toEqual(KEPT);
      expect([...objects.keys()].sort()).toEqual(
        [
          "catalog_food_product/catalog-food/catalog-image",
          "expense/other-expense/other-expense-image",
          "food_product/other-food/other-food-image",
        ].flatMap((key) => [key, `${key}-thumb`]),
      );
    });

    it("家に猫がいて削除できなければ、画像を削除しない", async () => {
      await db.insert(cats).values({
        id: "cat",
        householdId: "home",
        name: "たま",
        sex: "female",
      });

      expect((await deleteHousehold("home", "owner", ENV)).ok).toBe(false);
      expect(await mediaIds()).toEqual(ALL);
      expect(objects.size).toBe(ALL.length * 2 + 1);
      expect(bucket.delete).not.toHaveBeenCalled();
    });

    it("オーナーでなく削除できなければ、画像を削除しない", async () => {
      expect((await deleteHousehold("home", "member", ENV)).ok).toBe(false);
      expect(await mediaIds()).toEqual(ALL);
      expect(bucket.delete).not.toHaveBeenCalled();
    });

    it("画像の削除に失敗しても、家の削除は成功として返し、画像の行は残す", async () => {
      const consoleError = vi
        .spyOn(console, "error")
        .mockImplementation(() => {});
      bucket.delete.mockRejectedValueOnce(new Error("R2 failed"));

      expect(await deleteHousehold("home", "owner", ENV)).toEqual({ ok: true });
      expect(await getHouseholdName("home")).toBeUndefined();
      expect(await mediaIds()).toEqual(ALL);
      expect(consoleError).toHaveBeenCalled();
      consoleError.mockRestore();
    });
  });

  it("オーナーは、猫のいない家を家に属するデータごと削除できる", async () => {
    expect(await deleteHousehold("home", "owner", ENV)).toEqual({ ok: true });

    expect(await countRows("home")).toEqual({
      households: 0,
      members: 0,
      expenses: 0,
      changeLogs: 0,
      foodProducts: 0,
      presets: 0,
      presetItems: 0,
      schedules: 0,
      memoLabels: 0,
      invitations: 0,
      notifications: 0,
      pushDeliveries: 0,
      recordExports: 0,
    });
    // ほかの家は消さない
    expect(await getHouseholdName("other")).toBe("別の家");
    expect(await getMemberIds("other")).toEqual(["other-owner"]);
    expect(
      await db
        .select()
        .from(householdInvitations)
        .where(eq(householdInvitations.householdId, "other")),
    ).toHaveLength(1);
  });

  it("猫・通院記録の紐付けが残った支出も削除できる", async () => {
    // 猫を削除すると支出との紐付けも外れるが、外れずに残っていても削除できることを確かめる
    await db.insert(cats).values({
      id: "other-cat",
      householdId: "other",
      name: "たま",
      sex: "female",
    });
    await db
      .insert(expenseRecordCats)
      .values({ expenseRecordId: "home-expense", catId: "other-cat" });

    expect(await deleteHousehold("home", "owner", ENV)).toEqual({ ok: true });
    expect(await getHouseholdName("home")).toBeUndefined();
    expect(await db.select().from(expenseRecordCats)).toEqual([]);
  });

  it("家に猫がいれば、何も削除せずに理由を返す", async () => {
    await db.insert(cats).values({
      id: "cat",
      householdId: "home",
      name: "たま",
      sex: "female",
    });

    expect(await deleteHousehold("home", "owner", ENV)).toEqual({
      ok: false,
      error: HOUSEHOLD_HAS_CATS_MESSAGE,
    });
    expect(await countRows("home")).toEqual(SEEDED);
  });

  it("オーナーでないメンバーは、何も削除できない", async () => {
    expect(await deleteHousehold("home", "member", ENV)).toEqual({
      ok: false,
      error: "家を削除できるのはオーナーだけです",
    });
    expect(await countRows("home")).toEqual(SEEDED);
  });

  it("ほかの家のオーナーは、何も削除できない", async () => {
    expect((await deleteHousehold("home", "other-owner", ENV)).ok).toBe(false);
    expect(await countRows("home")).toEqual(SEEDED);
  });

  it("オーナーを移譲した元のオーナーは、削除できない", async () => {
    await db
      .update(householdMembers)
      .set({ role: "member" })
      .where(eq(householdMembers.userId, "owner"));
    await db
      .update(householdMembers)
      .set({ role: "owner" })
      .where(
        and(
          eq(householdMembers.householdId, "home"),
          eq(householdMembers.userId, "member"),
        ),
      );

    expect((await deleteHousehold("home", "owner", ENV)).ok).toBe(false);
    expect(await countRows("home")).toEqual(SEEDED);
  });
});
