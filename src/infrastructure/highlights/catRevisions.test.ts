// @vitest-environment node
import { and, eq, sql } from "drizzle-orm";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  brushingRecords,
  catHighlightCaches,
  catRevisions,
  cats,
  cleaningRecords,
  cleaningTargets,
  expenseRecordCats,
  expenseRecordHospitalVisits,
  expenseRecords,
  feedingRecords,
  feedingSchedules,
  foodProducts,
  hospitalVisits,
  householdMembers,
  medicationDoses,
  medications,
  memoLabels,
  memoRecords,
  notificationSettings,
  poopRecords,
  RECORD_CHANGE_LOG_RECORD_TYPES,
  type RecordChangeLogRecordType,
  recordChangeLogs,
  shampooRecords,
  symptoms,
  vomitRecords,
  waterRecords,
  weightRecords,
} from "@/db/schema";
import { createTestDb, TEST_D1, type TestDb } from "@/db/testing/testDb";
import { createCatRepository } from "@/infrastructure/cats/catRepository";
import { insertHouseholds } from "@/testing/graphql/fixtures";
import { listHighlightSources } from "./queries";

vi.mock("@/db/client", () => import("@/db/testing/testDb"));

/*
 * ハイライトのもとになるものが変わると、猫の番号（`cat_revisions`）が増えることを確かめる。増えないと、変わる前の
 * ハイライトが、日付が変わるまで残る。番号はマイグレーションのトリガーが増やす（src/db/README.md）
 */

let db: TestDb;
let queries: string[];

beforeEach(async () => {
  ({ db, queries } = await createTestDb());
  await insertHouseholds(db);
});

/**
 * 記録と、記録と一緒に保存するものを入れるテーブル。書き込みは同じ batch で必ず変更の履歴を足す
 * （src/db/recordChangeLog.ts）ため、履歴のトリガーが番号を増やす
 */
const RECORD_TABLES = [
  "brushing_records",
  "cleaning_records",
  "expense_records",
  "feeding_record_items",
  "feeding_records",
  "hospital_visits",
  "medication_doses",
  "medications",
  "memo_record_labels",
  "memo_records",
  "poop_records",
  "shampoo_records",
  "symptoms",
  "vomit_records",
  "water_records",
  "weight_records",
];

/** 履歴を足さずに書き込むテーブルと、house-1 の cat-1 のハイライトが変わる書き込み。並べた順に行う */
const CHANGES: Record<string, Record<string, () => PromiseLike<unknown>>> = {
  cats: {
    編集: () =>
      db.update(cats).set({ birthDate: "2020-04-01" }).where(eq(cats.id, CAT)),
  },
  cleaning_targets: {
    追加: () => db.insert(cleaningTargets).values(TARGET),
    編集: () => db.update(cleaningTargets).set({ isActive: false }),
    削除: () => db.delete(cleaningTargets),
  },
  notification_settings: {
    追加: () =>
      db
        .insert(notificationSettings)
        .values({ catId: CAT, kind: "shampoo_elapsed", isEnabled: false }),
    編集: () => db.update(notificationSettings).set({ isEnabled: true }),
    削除: () => db.delete(notificationSettings),
  },
  feeding_schedules: {
    追加: () =>
      db.insert(feedingSchedules).values({ householdId: HOUSE, time: "07:00" }),
    編集: () => db.update(feedingSchedules).set({ time: "08:00" }),
    削除: () => db.delete(feedingSchedules),
  },
  food_products: {
    編集: async () => {
      await db.insert(foodProducts).values(FOOD);
      await db.update(foodProducts).set({ name: "まぐろ" });
    },
  },
  memo_labels: {
    編集: async () => {
      await db.insert(memoLabels).values({ householdId: HOUSE, name: "通院" });
      await db.update(memoLabels).set({ name: "病院" });
    },
    削除: () => db.delete(memoLabels),
  },
  household_members: {
    削除: () =>
      db
        .delete(householdMembers)
        .where(
          and(
            eq(householdMembers.householdId, HOUSE),
            eq(householdMembers.userId, "family"),
          ),
        ),
    追加: () =>
      db
        .insert(householdMembers)
        .values({ householdId: HOUSE, userId: "family", role: "member" }),
  },
  expense_record_hospital_visits: {
    追加: async () => {
      await db.insert(hospitalVisits).values(VISIT);
      await db.insert(expenseRecords).values(EXPENSE);
      await db
        .insert(expenseRecordHospitalVisits)
        .values({ expenseRecordId: "record", hospitalVisitId: "record" });
    },
    削除: () => db.delete(expenseRecordHospitalVisits),
  },
  expense_record_cats: {
    追加: async () => {
      await db.insert(expenseRecords).values(EXPENSE).onConflictDoNothing();
      await db
        .insert(expenseRecordCats)
        .values({ expenseRecordId: "record", catId: CAT });
    },
    削除: () => db.delete(expenseRecordCats),
  },
};

const CAT = "cat-1";
const HOUSE = "house-1";
const AT = new Date("2026-12-22T08:00:00Z");
const RECORD = { id: "record", catId: CAT };
const TARGET = { id: "target", catId: CAT, name: "トイレ", frequencyValue: 7 };
const FOOD = {
  householdId: HOUSE,
  name: "ささみ",
  kcalPer100g: 100,
  packageAmountG: 50,
  nutritionType: "complete" as const,
  textureType: "wet" as const,
};
const VISIT = { ...RECORD, visitedAt: AT, reason: "定期検診" };
const EXPENSE = {
  id: "record",
  householdId: HOUSE,
  spentAt: AT,
  amountYen: 1000,
  category: "food" as const,
};
const MEDICATION = {
  name: "目薬",
  doseAmount: "1滴",
  dosesPerDay: 1,
  startDate: "2026-12-01",
};

/** cat-1 の、ID が `record` の記録を入れる */
const INSERT_RECORD: Record<
  RecordChangeLogRecordType,
  () => PromiseLike<unknown>
> = {
  feeding_record: () =>
    db.insert(feedingRecords).values({ ...RECORD, occurredAt: AT }),
  poop_record: () =>
    db
      .insert(poopRecords)
      .values({ ...RECORD, occurredAt: AT, consistency: "normal" }),
  weight_record: () =>
    db.insert(weightRecords).values({
      ...RECORD,
      occurredAt: AT,
      inputMethod: "direct",
      catWeightKg: 4,
    }),
  vomit_record: () =>
    db.insert(vomitRecords).values({ ...RECORD, occurredAt: AT }),
  water_record: () =>
    db.insert(waterRecords).values({
      ...RECORD,
      occurredAt: AT,
      measurementMethod: "scale",
      suppliedAmountMl: 200,
    }),
  shampoo_record: () =>
    db.insert(shampooRecords).values({ ...RECORD, performedAt: AT }),
  brushing_record: () =>
    db.insert(brushingRecords).values({ ...RECORD, performedAt: AT }),
  cleaning_record: async () => {
    await db.insert(cleaningTargets).values(TARGET);
    await db
      .insert(cleaningRecords)
      .values({ ...RECORD, cleaningTargetId: "target", performedAt: AT });
  },
  symptom: () =>
    db.insert(symptoms).values({
      ...RECORD,
      symptomType: "涙目",
      onsetAt: AT,
      status: "ongoing",
    }),
  medication: () => db.insert(medications).values({ ...RECORD, ...MEDICATION }),
  medication_dose: async () => {
    await db
      .insert(medications)
      .values({ id: "medication", catId: CAT, ...MEDICATION });
    await db
      .insert(medicationDoses)
      .values({ ...RECORD, medicationId: "medication", occurredAt: AT });
  },
  hospital_visit: () => db.insert(hospitalVisits).values(VISIT),
  memo_record: () =>
    db.insert(memoRecords).values({ ...RECORD, content: "元気" }),
  expense: async () => {
    await db.insert(expenseRecords).values(EXPENSE);
    await db
      .insert(expenseRecordCats)
      .values({ expenseRecordId: "record", catId: CAT });
  },
};

async function revisionOf(catId: string): Promise<number> {
  const [row] = await db
    .select({ revision: catRevisions.revision })
    .from(catRevisions)
    .where(eq(catRevisions.catId, catId));
  return row?.revision ?? 0;
}

/** cat-1 の番号が増え、別の家の猫の番号は変わらないことを確かめる */
async function expectIncreased(change: () => PromiseLike<unknown>) {
  const before = await revisionOf(CAT);
  await change();
  expect(await revisionOf(CAT)).toBeGreaterThan(before);
  expect(await revisionOf("other")).toBe(0);
}

const addLog = (
  recordType: RecordChangeLogRecordType,
  action: "create" | "update" | "delete",
) =>
  db
    .insert(recordChangeLogs)
    .values({ recordType, recordId: "record", action, userId: "user-1" });

it("ハイライトが読むテーブルは、どれも、変わると番号が増えることを確かめている", async () => {
  queries.length = 0;
  await listHighlightSources([CAT], AT, TEST_D1);
  const tables = new Set(
    queries.flatMap((query) =>
      [...query.matchAll(/\b(?:from|join)\s+"(\w+)"/gi)].map(
        ([, table]) => table,
      ),
    ),
  );
  const existing = await db.all<{ name: string }>(
    sql`SELECT name FROM sqlite_schema WHERE type = 'table'`,
  );
  // `WITH` で付けた名前などを除く
  const read = existing
    .map(({ name }) => name)
    .filter((name) => tables.has(name) && name !== "cat_revisions")
    .sort();

  // 新しいテーブルを読むカードを足して落ちたら、番号を増やすトリガーをマイグレーションで足してから、ここに足す
  expect(read).toEqual(
    [...RECORD_TABLES, "record_change_logs", ...Object.keys(CHANGES)].sort(),
  );
});

describe("記録の履歴を足すと、その記録の猫の番号が増える", () => {
  it.each(RECORD_CHANGE_LOG_RECORD_TYPES)("%s", async (recordType) => {
    await INSERT_RECORD[recordType]();

    await expectIncreased(() => addLog(recordType, "create"));
    await expectIncreased(() => addLog(recordType, "update"));
    await expectIncreased(() => addLog(recordType, "delete"));
  });

  it("支出は、関連する猫でなくても、病院代をひもづけた通院の猫も増える", async () => {
    await db.insert(hospitalVisits).values(VISIT);
    await db.insert(expenseRecords).values(EXPENSE);
    await db
      .insert(expenseRecordHospitalVisits)
      .values({ expenseRecordId: "record", hospitalVisitId: "record" });

    await expectIncreased(() => addLog("expense", "update"));
  });
});

describe("履歴を足さない書き込みでも、番号が増える", () => {
  it.each(Object.entries(CHANGES))("%s", async (_, changes) => {
    for (const change of Object.values(changes)) {
      await expectIncreased(change);
    }
  });
});

it("猫を削除すると、番号と、残しておいたハイライトも消える", async () => {
  await INSERT_RECORD.expense();
  await INSERT_RECORD.cleaning_record();
  await addLog("expense", "create");
  await db.insert(catHighlightCaches).values({
    catId: CAT,
    revision: 1,
    appVersion: "version",
    expiresAt: AT,
    highlights: [],
  });

  await createCatRepository(TEST_D1).removeForUser("user-1", CAT);

  expect(await db.select().from(cats).where(eq(cats.id, CAT))).toEqual([]);
  expect(await db.select().from(catHighlightCaches)).toEqual([]);
  expect(await revisionOf(CAT)).toBe(0);
});
