// @vitest-environment node

import { drizzle } from "drizzle-orm/sql-js";
import { migrate } from "drizzle-orm/sql-js/migrator";
import initSqlJs from "sql.js";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { D1_MAX_BOUND_PARAMETERS } from "@/db/batch";
import type { getDb } from "@/db/client";
import {
  cats,
  expenseRecordCats,
  expenseRecords,
  feedingRecordItems,
  feedingRecords,
  foodProducts,
  households,
  mediaAssets,
  memoLabels,
  memoRecordLabels,
  memoRecords,
  poopRecords,
  weightRecords,
} from "@/db/schema";
import { TEST_D1 } from "@/db/testing/testDb";
import { POOP_RECORD_MEDIA_TYPE } from "@/features/poop-records/domain/media";
import type { TimelineEntry } from "../domain/timelineEntry";
import { listTimelineForMonth } from "./queries";

function expectWeightRecord(entry: TimelineEntry) {
  if (entry.type !== "weight") {
    throw new Error(`expected a "weight" entry, got "${entry.type}"`);
  }
  return entry.record;
}

// PR35 で `listTimelineForMonth` に `d1` 引数を追加した（Service Bindings
// 経由の呼び出しに対応するため）。既存の Server Component からの呼び出し
// （`d1` を渡さない）を壊していないことを、この回帰テストで確認する
let db: ReturnType<typeof getDb>;
let sqlite: InstanceType<Awaited<ReturnType<typeof initSqlJs>>["Database"]>;
vi.mock("@/db/client", () => ({
  getDb: () => db,
}));

describe("listTimelineForMonth", () => {
  beforeAll(async () => {
    const SQL = await initSqlJs();
    sqlite = new SQL.Database();
    db = drizzle(sqlite) as unknown as ReturnType<typeof getDb>;
    await migrate(db as unknown as ReturnType<typeof drizzle>, {
      migrationsFolder: "./drizzle",
    });
  });

  it("種別をまたいで発生日時の降順にマージし、メディアも引き当てる", async () => {
    const [cat] = await db
      .insert(cats)
      .values({ name: "たま", sex: "female" })
      .returning();

    const [poop] = await db
      .insert(poopRecords)
      .values({
        catId: cat.id,
        occurredAt: new Date("2026-05-10T00:00:00.000Z"),
        consistency: "normal",
      })
      .returning();
    const [media] = await db
      .insert(mediaAssets)
      .values({
        recordType: POOP_RECORD_MEDIA_TYPE,
        recordId: poop.id,
        objectKey: "poop/1.jpg",
        mimeType: "image/jpeg",
      })
      .returning();

    await db.insert(weightRecords).values({
      catId: cat.id,
      occurredAt: new Date("2026-05-15T00:00:00.000Z"),
      inputMethod: "direct",
      catWeightKg: 4.2,
    });

    // 対象月の範囲外（4月）は含まれないことも合わせて確認する
    await db.insert(weightRecords).values({
      catId: cat.id,
      occurredAt: new Date("2026-04-30T00:00:00.000Z"),
      inputMethod: "direct",
      catWeightKg: 4.1,
    });

    const result = await listTimelineForMonth(
      cat.id,
      2026,
      5,
      undefined,
      TEST_D1,
    );

    expect(result.entries.map((e) => e.type)).toEqual(["weight", "poop"]);
    expect(result.hasMore).toBe(false);
    expect(result.entries[1].media).toHaveLength(1);
    expect(result.entries[1].media[0].id).toBe(media.id);
  });

  it("メモは、付いているラベルを作った順に添える", async () => {
    await db
      .insert(households)
      .values({ id: "timeline-memo-home", name: "メモの家" });
    const [cat] = await db
      .insert(cats)
      .values({ name: "くろ", sex: "male", householdId: "timeline-memo-home" })
      .returning();
    const [labeled, unlabeled] = await db
      .insert(memoRecords)
      .values([
        {
          catId: cat.id,
          recordedAt: new Date("2026-05-20T00:00:00.000Z"),
          content: "ラベルあり",
        },
        {
          catId: cat.id,
          recordedAt: new Date("2026-05-19T00:00:00.000Z"),
          content: "ラベルなし",
        },
      ])
      .returning();
    const labels = [
      { id: "timeline-label-1", name: "病院" },
      { id: "timeline-label-2", name: "大事" },
    ];
    await db.insert(memoLabels).values(
      labels.map((label, index) => ({
        ...label,
        householdId: "timeline-memo-home",
        createdAt: new Date(Date.UTC(2026, 4, index + 1)),
      })),
    );
    await db
      .insert(memoRecordLabels)
      .values(
        labels.map(({ id }) => ({ memoRecordId: labeled.id, memoLabelId: id })),
      );

    const { entries } = await listTimelineForMonth(
      cat.id,
      2026,
      5,
      undefined,
      TEST_D1,
    );

    expect(
      entries.map((entry) => [
        entry.id,
        entry.type === "memo" && entry.record.labels,
      ]),
    ).toEqual([
      [labeled.id, labels],
      [unlabeled.id, []],
    ]);
  });

  it("支出は、猫に関連付いた猫の家の支出だけを含める", async () => {
    await db.insert(households).values([
      { id: "timeline-home", name: "わが家" },
      { id: "timeline-old-home", name: "前の家" },
    ]);
    const [cat] = await db
      .insert(cats)
      .values({ name: "みけ", sex: "female", householdId: "timeline-home" })
      .returning();
    await db.insert(expenseRecords).values([
      {
        id: "timeline-expense-home",
        householdId: "timeline-home",
        spentAt: new Date("2026-06-10T00:00:00.000Z"),
        amountYen: 1000,
        category: "food",
      },
      {
        id: "timeline-expense-old-home",
        householdId: "timeline-old-home",
        spentAt: new Date("2026-06-11T00:00:00.000Z"),
        amountYen: 2000,
        category: "food",
      },
    ]);
    await db.insert(expenseRecordCats).values([
      { expenseRecordId: "timeline-expense-home", catId: cat.id },
      { expenseRecordId: "timeline-expense-old-home", catId: cat.id },
    ]);

    const result = await listTimelineForMonth(
      cat.id,
      2026,
      6,
      undefined,
      TEST_D1,
    );

    expect(result.entries.map((entry) => entry.id)).toEqual([
      "timeline-expense-home",
    ]);
  });

  it("pageSize を超える件数は hasMore で正しく分割される", async () => {
    const [cat] = await db
      .insert(cats)
      .values({ name: "みけ", sex: "male" })
      .returning();

    for (let day = 1; day <= 3; day++) {
      await db.insert(weightRecords).values({
        catId: cat.id,
        occurredAt: new Date(`2026-06-0${day}T00:00:00.000Z`),
        inputMethod: "direct",
        catWeightKg: 3 + day,
      });
    }

    const firstPage = await listTimelineForMonth(
      cat.id,
      2026,
      6,
      {
        pageSize: 2,
        page: 1,
      },
      TEST_D1,
    );
    expect(firstPage.entries).toHaveLength(2);
    expect(firstPage.hasMore).toBe(true);
    // 降順のため最初のページは 6/3, 6/2
    expect(expectWeightRecord(firstPage.entries[0]).catWeightKg).toBeCloseTo(6);

    const secondPage = await listTimelineForMonth(
      cat.id,
      2026,
      6,
      {
        pageSize: 2,
        page: 2,
      },
      TEST_D1,
    );
    expect(secondPage.entries).toHaveLength(1);
    expect(secondPage.hasMore).toBe(false);
    expect(expectWeightRecord(secondPage.entries[0]).catWeightKg).toBeCloseTo(
      4,
    );

    // 総ページ数を超えるページは最終ページに丸める
    const beyondLastPage = await listTimelineForMonth(
      cat.id,
      2026,
      6,
      {
        pageSize: 2,
        page: 5,
      },
      TEST_D1,
    );
    expect(beyondLastPage).toEqual(secondPage);
  });

  it("date で指定した日だけに一覧を絞り込める", async () => {
    const [cat] = await db
      .insert(cats)
      .values({ name: "くろ", sex: "unknown" })
      .returning();

    await db.insert(weightRecords).values({
      catId: cat.id,
      occurredAt: new Date("2026-07-10T00:00:00.000Z"),
      inputMethod: "direct",
      catWeightKg: 3.5,
    });
    await db.insert(weightRecords).values({
      catId: cat.id,
      occurredAt: new Date("2026-07-11T00:00:00.000Z"),
      inputMethod: "direct",
      catWeightKg: 3.6,
    });

    const result = await listTimelineForMonth(
      cat.id,
      2026,
      7,
      {
        date: "2026-07-10",
      },
      TEST_D1,
    );

    expect(result.entries).toHaveLength(1);
    expect(expectWeightRecord(result.entries[0]).catWeightKg).toBeCloseTo(3.5);
  });

  it("types で指定した種類だけを、ページ分けの前に絞り込む", async () => {
    const [cat] = await db
      .insert(cats)
      .values({ name: "しろ", sex: "unknown", birthDate: "2020-08-05" })
      .returning();

    for (const day of [10, 11, 12]) {
      await db.insert(weightRecords).values({
        catId: cat.id,
        occurredAt: new Date(`2026-08-${day}T00:00:00.000Z`),
        inputMethod: "direct",
        catWeightKg: 4,
      });
    }
    await db.insert(poopRecords).values({
      catId: cat.id,
      occurredAt: new Date("2026-08-13T00:00:00.000Z"),
      consistency: "normal",
    });

    const result = await listTimelineForMonth(
      cat.id,
      2026,
      8,
      {
        pageSize: 2,
        types: ["birthday", "adoption", "poop"],
      },
      TEST_D1,
    );

    expect(result.entries.map((entry) => entry.type)).toEqual([
      "poop",
      "birthday",
    ]);
    expect(result.hasMore).toBe(false);

    const withoutAnniversaries = await listTimelineForMonth(
      cat.id,
      2026,
      8,
      {
        types: ["weight"],
      },
      TEST_D1,
    );
    expect(withoutAnniversaries.entries.map((entry) => entry.type)).toEqual([
      "weight",
      "weight",
      "weight",
    ]);
  });

  it("誕生日・お迎え記念日を、同じ日の記録より先頭に含める", async () => {
    const [cat] = await db
      .insert(cats)
      .values({
        name: "しろ",
        sex: "female",
        birthDate: "2026-03-31",
        adoptedAt: "2025-08-02",
      })
      .returning();

    // 同じ日の 0 時より後の記録
    await db.insert(weightRecords).values({
      catId: cat.id,
      occurredAt: new Date("2026-08-02T09:00:00.000Z"),
      inputMethod: "direct",
      catWeightKg: 2.1,
    });

    const result = await listTimelineForMonth(
      cat.id,
      2026,
      8,
      undefined,
      TEST_D1,
    );

    expect(
      result.entries.map((entry) => [
        entry.type,
        entry.occurredAt.toISOString(),
        entry.record,
      ]),
    ).toEqual([
      // 31日生まれは、31日がない月でも月末の日に生後の月数を出す
      [
        "birthday",
        "2026-08-31T00:00:00.000Z",
        { date: "2026-08-31", ageMonths: 5 },
      ],
      [
        "adoption",
        "2026-08-02T00:00:00.000Z",
        { date: "2026-08-02", years: 1 },
      ],
      ["weight", "2026-08-02T09:00:00.000Z", expect.anything()],
    ]);

    // 日付で絞り込んでも記念日は残る
    const filtered = await listTimelineForMonth(
      cat.id,
      2026,
      8,
      {
        date: "2026-08-31",
      },
      TEST_D1,
    );
    expect(filtered.entries.map((entry) => entry.type)).toEqual(["birthday"]);
  });

  it("メモリーへ移した猫は、メモリーへ移した日を最後に、それより後の記録・記念日を含めない", async () => {
    const [cat] = await db
      .insert(cats)
      .values({
        name: "そら",
        sex: "male",
        birthDate: "2015-08-20",
        memorialDate: "2026-08-10",
      })
      .returning();
    await db.insert(weightRecords).values([
      {
        catId: cat.id,
        occurredAt: new Date("2026-08-10T23:59:00.000Z"),
        inputMethod: "direct",
        catWeightKg: 3.1,
      },
      {
        catId: cat.id,
        occurredAt: new Date("2026-08-11T00:00:00.000Z"),
        inputMethod: "direct",
        catWeightKg: 3.0,
      },
    ]);

    // 誕生日の 8/20 も含めない
    const result = await listTimelineForMonth(
      cat.id,
      2026,
      8,
      undefined,
      TEST_D1,
    );

    expect(
      result.entries.map((entry) => [
        entry.type,
        entry.occurredAt.toISOString(),
      ]),
    ).toEqual([
      ["memorial", "2026-08-10T00:00:00.000Z"],
      ["weight", "2026-08-10T23:59:00.000Z"],
    ]);
    expect(result.entries[0].record).toEqual({ date: "2026-08-10" });

    const nextMonth = await listTimelineForMonth(
      cat.id,
      2026,
      9,
      undefined,
      TEST_D1,
    );
    expect(nextMonth.entries).toEqual([]);
  });

  it("論理削除した記録は含めない", async () => {
    await db.insert(households).values({ id: "deleted-home", name: "わが家" });
    const [cat] = await db
      .insert(cats)
      .values({ name: "しろ", sex: "female", householdId: "deleted-home" })
      .returning();
    const [food] = await db
      .insert(foodProducts)
      .values({
        name: "ウェット",
        kcalPer100g: 80,
        packageAmountG: 70,
        nutritionType: "complete",
        textureType: "wet",
      })
      .returning();
    const deletedAt = new Date("2026-07-20T00:00:00.000Z");
    await db.insert(poopRecords).values([
      {
        id: "deleted-poop-live",
        catId: cat.id,
        occurredAt: new Date("2026-07-10T00:00:00.000Z"),
        consistency: "normal",
      },
      {
        id: "deleted-poop-deleted",
        catId: cat.id,
        occurredAt: new Date("2026-07-11T00:00:00.000Z"),
        consistency: "soft",
        deletedAt,
      },
    ]);
    await db.insert(feedingRecords).values({
      id: "deleted-meal",
      catId: cat.id,
      occurredAt: new Date("2026-07-12T00:00:00.000Z"),
      deletedAt,
    });
    await db.insert(feedingRecordItems).values({
      feedingRecordId: "deleted-meal",
      foodProductId: food.id,
      givenAmountG: 30,
    });
    await db.insert(expenseRecords).values({
      id: "deleted-expense",
      householdId: "deleted-home",
      spentAt: new Date("2026-07-13T00:00:00.000Z"),
      amountYen: 3000,
      category: "food",
      deletedAt,
    });
    await db
      .insert(expenseRecordCats)
      .values({ expenseRecordId: "deleted-expense", catId: cat.id });

    const result = await listTimelineForMonth(
      cat.id,
      2026,
      7,
      undefined,
      TEST_D1,
    );

    expect(result.entries.map((entry) => entry.id)).toEqual([
      "deleted-poop-live",
    ]);
  });

  it("ごはんの記録が多くても、明細を D1 のバインドパラメーターの上限内で取得する", async () => {
    const [cat] = await db
      .insert(cats)
      .values({ name: "くろ", sex: "male" })
      .returning();
    const [food] = await db
      .insert(foodProducts)
      .values({
        name: "カリカリ",
        kcalPer100g: 380,
        packageAmountG: 500,
        nutritionType: "complete",
        textureType: "dry",
      })
      .returning();
    // 1 か月に、1 日 6 回ずつ記録する
    const meals = Array.from({ length: 28 * 6 }, (_, index) => ({
      id: `meal-${index}`,
      catId: cat.id,
      occurredAt: new Date(
        Date.UTC(2026, 1, 1 + Math.floor(index / 6), (index % 6) * 4),
      ),
    }));
    for (const rows of [
      meals.slice(0, 30),
      meals.slice(30, 60),
      meals.slice(60, 90),
      meals.slice(90, 120),
      meals.slice(120, 150),
      meals.slice(150),
    ]) {
      await db.insert(feedingRecords).values(rows);
      await db.insert(feedingRecordItems).values(
        rows.map((meal) => ({
          feedingRecordId: meal.id,
          foodProductId: food.id,
          givenAmountG: 20,
        })),
      );
    }

    // D1 と同じく、1 クエリのバインドパラメーターが上限を超えたら失敗させる
    const original = db;
    db = drizzle(sqlite, {
      logger: {
        logQuery: (_query, params) => {
          expect(params.length).toBeLessThanOrEqual(D1_MAX_BOUND_PARAMETERS);
        },
      },
    }) as unknown as ReturnType<typeof getDb>;
    try {
      const result = await listTimelineForMonth(
        cat.id,
        2026,
        2,
        {
          pageSize: 100,
        },
        TEST_D1,
      );
      const feedings = result.entries.filter(
        (entry) => entry.type === "feeding",
      );
      // どの記録にも明細が付く
      expect(feedings).toHaveLength(100);
      expect(result.hasMore).toBe(true);
      for (const entry of feedings) {
        expect(entry.record.items.map((item) => item.foodProductName)).toEqual([
          "カリカリ",
        ]);
      }
    } finally {
      db = original;
    }
  });
});
