// @vitest-environment node

import { eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/sql-js";
import { migrate } from "drizzle-orm/sql-js/migrator";
import initSqlJs from "sql.js";
import { beforeAll, describe, expect, it, vi } from "vitest";
import type { getDb } from "@/db/client";
import { cats, notifications, recordChangeLogs, symptoms } from "@/db/schema";
import { TEST_D1 } from "@/db/testing/testDb";
import type { SymptomFormInput } from "@/domain/symptoms/schema";

// `getDb` をテスト用の sql.js に差し替え、D1 専用の `db.batch` は順番に実行するだけの簡易実装で補う
let db: ReturnType<typeof getDb>;
vi.mock("@/db/client", () => ({
  getDb: () => db,
}));
const { deleteMediaAssetsByRecord } = vi.hoisted(() => ({
  deleteMediaAssetsByRecord: vi.fn(async () => {}),
}));
vi.mock("@/features/media/infrastructure/storage", () => ({
  deleteMediaAssetsByRecord,
}));
const { deleteSymptom, updateSymptom } = await import("./mutations");

/** 記録を操作した人 */
const actor = { userId: "user-1", mcpClientId: null, apiTokenId: null };

beforeAll(async () => {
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
});

async function setup() {
  const [cat] = await db
    .insert(cats)
    .values({ name: "たま", sex: "female" })
    .returning();
  const [symptom] = await db
    .insert(symptoms)
    .values({
      catId: cat.id,
      symptomType: "くしゃみ",
      onsetAt: new Date("2026-08-01T09:00:00.000Z"),
      status: "ongoing",
    })
    .returning();
  const [notification] = await db
    .insert(notifications)
    .values({
      catId: cat.id,
      kind: "symptom_ongoing",
      referenceId: symptom.id,
      dedupeKey: `dedupe-${crypto.randomUUID()}`,
      title: "たまの「くしゃみ」は解消しましたか？",
      body: "「くしゃみ」の症状が「継続中」のまま1ヶ月が経過しました",
      url: `/cats/${cat.id}/symptoms/${symptom.id}/edit`,
      dueAt: new Date(),
    })
    .returning();
  return { cat, symptom, notification };
}

function makeInput(status: SymptomFormInput["status"]): SymptomFormInput {
  return {
    symptomType: "くしゃみ",
    onsetDate: "2026-08-01",
    onsetTime: "09:00",
    status,
  };
}

async function findNotification(id: string) {
  const [notification] = await db
    .select()
    .from(notifications)
    .where(eq(notifications.id, id));
  return notification;
}

describe("updateSymptom", () => {
  it("解消にすると、未対応の確認通知を完了にする", async () => {
    const { cat, symptom, notification } = await setup();

    await updateSymptom(
      cat.id,
      symptom.id,
      makeInput("resolved"),
      actor,
      TEST_D1,
    );

    expect((await findNotification(notification.id)).status).toBe("done");
  });

  it("解消以外の状態で保存しても、確認通知はそのまま残す", async () => {
    const { cat, symptom, notification } = await setup();

    await updateSymptom(
      cat.id,
      symptom.id,
      makeInput("improving"),
      actor,
      TEST_D1,
    );

    expect((await findNotification(notification.id)).status).toBe("pending");
  });
});

describe("deleteSymptom", () => {
  it("症状を論理削除し、その症状の確認通知は削除する。添付は残す", async () => {
    const { cat, symptom, notification } = await setup();

    await deleteSymptom(cat.id, symptom.id, actor, TEST_D1);

    expect(deleteMediaAssetsByRecord).not.toHaveBeenCalled();
    expect(await findNotification(notification.id)).toBeUndefined();
    const [deleted] = await db
      .select()
      .from(symptoms)
      .where(eq(symptoms.id, symptom.id));
    expect(deleted.deletedAt).toBeInstanceOf(Date);
  });

  it("履歴に、削除した人を残す", async () => {
    const { cat, symptom } = await setup();

    await deleteSymptom(cat.id, symptom.id, actor, TEST_D1);

    const logs = await db
      .select()
      .from(recordChangeLogs)
      .where(eq(recordChangeLogs.recordId, symptom.id));
    expect(logs).toEqual([
      expect.objectContaining({
        recordType: "symptom",
        action: "delete",
        userId: "user-1",
        mcpClientId: null,
      }),
    ]);
  });

  it("別の猫の症状 ID を渡しても、添付も症状も削除しない", async () => {
    const { symptom } = await setup();
    const [ownCat] = await db
      .insert(cats)
      .values({ name: "ミケ", sex: "female" })
      .returning();
    deleteMediaAssetsByRecord.mockClear();

    await deleteSymptom(ownCat.id, symptom.id, actor, TEST_D1);

    expect(deleteMediaAssetsByRecord).not.toHaveBeenCalled();
    const [kept] = await db
      .select()
      .from(symptoms)
      .where(eq(symptoms.id, symptom.id));
    expect(kept.deletedAt).toBeNull();
  });
});
