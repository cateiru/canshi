// @vitest-environment node
import { eq } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  brushingRecords,
  cats,
  cleaningRecords,
  cleaningTargets,
  expenseRecordCats,
  expenseRecords,
  feedingRecordItems,
  feedingRecords,
  foodProducts,
  hospitalVisits,
  medicationDoses,
  medications,
  memoRecords,
  poopRecords,
  shampooRecords,
  symptoms,
  type User,
  vomitRecords,
  waterRecords,
  weightRecords,
} from "@/db/schema";
import { createTestDb, TEST_D1, type TestDb } from "@/db/testing/testDb";
import {
  errorCodeOf,
  executeGraphql,
} from "@/features/graphql/testing/executeGraphql";
import { insertHouseholds } from "@/features/graphql/testing/fixtures";
import { listTimelineForMonth } from "@/infrastructure/timeline/queries";

vi.mock("@/db/client", () => import("@/db/testing/testDb"));

let db: TestDb;
let queries: string[];
let user: User;

beforeEach(async () => {
  // 日本時間の 2026-12-24 19:00
  vi.useFakeTimers({
    toFake: ["Date"],
    now: new Date("2026-12-24T10:00:30Z"),
  });
  ({ db, queries } = await createTestDb());
  ({ user } = await insertHouseholds(db));
});
afterEach(() => {
  vi.useRealTimers();
});

const execute = (query: string, variables: Record<string, unknown> = {}) =>
  executeGraphql(user, query, variables);

/** 猫に、13 種類の記録を 1 件ずつ入れる。日時は `day` 日の、種類ごとに 1 時間ずつ違う時刻 */
async function insertAllRecords(catId: string, prefix: string, day: string) {
  const at = (hour: number) =>
    new Date(`${day}T${String(hour).padStart(2, "0")}:30:00Z`);
  const row = (type: string) => ({ id: `${prefix}-${type}`, catId });
  await db.insert(foodProducts).values({
    id: `${prefix}-food`,
    householdId: "house-1",
    name: "カリカリ",
    kcalPer100g: 400,
    packageAmountG: 1500,
    nutritionType: "complete",
    textureType: "dry",
  });
  await db
    .insert(feedingRecords)
    .values({ ...row("feeding"), occurredAt: at(1) });
  await db.insert(feedingRecordItems).values({
    feedingRecordId: `${prefix}-feeding`,
    foodProductId: `${prefix}-food`,
    givenAmountG: 30,
    leftoverAmountG: 5,
    estimatedIntakeG: 25,
    estimatedKcal: 100,
    sortOrder: 0,
  });
  await db
    .insert(poopRecords)
    .values({ ...row("poop"), occurredAt: at(2), consistency: "normal" });
  await db.insert(weightRecords).values({
    ...row("weight"),
    occurredAt: at(3),
    inputMethod: "direct",
    catWeightKg: 4.2,
  });
  await db.insert(vomitRecords).values({ ...row("vomit"), occurredAt: at(4) });
  await db.insert(waterRecords).values({
    ...row("water"),
    occurredAt: at(5),
    measurementMethod: "scale",
    suppliedAmountMl: 200,
  });
  await db
    .insert(shampooRecords)
    .values({ ...row("shampoo"), performedAt: at(6) });
  await db
    .insert(brushingRecords)
    .values({ ...row("brushing"), performedAt: at(7) });
  await db.insert(cleaningTargets).values({
    id: `${prefix}-target`,
    catId,
    name: "猫砂",
    frequencyValue: 7,
    frequencyUnit: "days",
  });
  await db.insert(cleaningRecords).values({
    ...row("cleaning"),
    cleaningTargetId: `${prefix}-target`,
    performedAt: at(8),
  });
  await db.insert(symptoms).values({
    ...row("symptom"),
    onsetAt: at(9),
    symptomType: "せき",
    status: "ongoing",
  });
  const medication = {
    catId,
    doseAmount: "1錠",
    dosesPerDay: 2,
    startDate: "2026-12-01",
  };
  await db.insert(medications).values([
    { ...medication, id: `${prefix}-medication`, name: "せき止め" },
    {
      ...medication,
      id: `${prefix}-deleted-medication`,
      name: "消した薬",
      deletedAt: new Date(),
    },
  ]);
  await db.insert(medicationDoses).values([
    {
      ...row("medicationDose"),
      medicationId: `${prefix}-medication`,
      occurredAt: at(10),
    },
    {
      ...row("deletedMedicationDose"),
      medicationId: `${prefix}-deleted-medication`,
      occurredAt: at(10),
    },
  ]);
  await db
    .insert(hospitalVisits)
    .values({ ...row("hospitalVisit"), visitedAt: at(11), reason: "健診" });
  await db.insert(expenseRecords).values({
    id: `${prefix}-expense`,
    householdId: "house-1",
    spentAt: new Date(`${day}T00:00:00Z`),
    amountYen: 1000,
    category: "food",
  });
  await db
    .insert(expenseRecordCats)
    .values({ expenseRecordId: `${prefix}-expense`, catId });
  await db.insert(memoRecords).values([
    { ...row("memo"), recordedAt: at(12), content: "メモ" },
    { ...row("undated"), content: "日付なし" },
  ]);
  await db.insert(poopRecords).values({
    ...row("deleted"),
    occurredAt: at(13),
    consistency: "normal",
    deletedAt: new Date(),
  });
}

const PAGE = `query (
  $catId: ID!, $from: LocalDate, $to: LocalDate, $types: [TimelineEntryType!]
  $first: Int, $after: String, $last: Int, $before: String
) {
  cat(id: $catId) {
    timeline(
      from: $from, to: $to, types: $types
      first: $first, after: $after, last: $last, before: $before
    ) {
      totalCount
      pageInfo { hasNextPage hasPreviousPage startCursor endCursor }
      edges { node { id type occurredDate occurredTime } }
    }
    timelineCalendar(from: $from, to: $to, types: $types) { date types }
  }
}`;

async function read(variables: Record<string, unknown> = {}) {
  const { data, errors } = await execute(PAGE, {
    catId: "cat-1",
    first: 100,
    ...variables,
  });
  expect(errors).toBe(undefined);
  const { timeline, timelineCalendar } = data.cat;
  return {
    ...timeline,
    ids: timeline.edges.map(({ node }: { node: { id: string } }) => node.id),
    calendar: timelineCalendar,
  };
}

describe("猫のタイムライン", () => {
  it("外部接続の読み取りと、同じ記録・記念日を同じ順に返す", async () => {
    await db
      .update(cats)
      .set({ birthDate: "2020-12-10", adoptedAt: "2021-12-10" })
      .where(eq(cats.id, "cat-1"));
    await insertAllRecords("cat-1", "a", "2026-12-10");
    await insertAllRecords("cat-1", "b", "2026-12-31");
    await insertAllRecords("cat-1", "next", "2027-01-01");
    await insertAllRecords("other", "other", "2026-12-10");

    const month = await listTimelineForMonth(
      "cat-1",
      2026,
      12,
      {
        pageSize: 100,
      },
      TEST_D1,
    );
    const result = await read({ from: "2026-12-01", to: "2026-12-31" });

    const enumOf = (type: string) =>
      type.replace(/[A-Z]/g, "_$&").toUpperCase();
    // 記念日の ID だけは、カーソルに使える形に変えている
    const idOf = (id: string) => id.replaceAll(":", "-");
    expect(result.ids).toEqual(month.entries.map(({ id }) => idOf(id)));
    expect(result.ids).toHaveLength(2 * 13 + 2);
    expect(result.totalCount).toBe(2 * 13 + 2);
    expect(
      result.edges.map(({ node }: { node: { type: string } }) => node.type),
    ).toEqual(month.entries.map(({ type }) => enumOf(type)));
    expect(
      result.edges.filter(
        ({ node }: { node: { occurredDate: string } }) =>
          node.occurredDate === "2026-12-10",
      )[2].node,
    ).toEqual({
      id: "a-memo",
      type: "MEMO",
      occurredDate: "2026-12-10",
      occurredTime: "12:30",
    });

    const { calendar } = await read({ from: "2026-11-01", to: "2027-01-31" });
    const recordTypes = [
      "FEEDING",
      "POOP",
      "WEIGHT",
      "VOMIT",
      "WATER",
      "SHAMPOO",
      "BRUSHING",
      "CLEANING",
      "SYMPTOM",
      "MEDICATION_DOSE",
      "HOSPITAL_VISIT",
      "EXPENSE",
      "MEMO",
    ];
    expect(calendar).toEqual([
      { date: "2026-12-10", types: ["BIRTHDAY", "ADOPTION", ...recordTypes] },
      { date: "2026-12-31", types: recordTypes },
      { date: "2027-01-01", types: recordTypes },
    ]);
  });

  it("種別をまたいで、カーソルで前後のページを読める", async () => {
    await db
      .update(cats)
      .set({ birthDate: "2026-11-10" })
      .where(eq(cats.id, "cat-1"));
    await insertAllRecords("cat-1", "a", "2026-12-10");
    await insertAllRecords("cat-1", "b", "2026-12-09");
    const all = await read();
    // 記録 26 件と、生まれた日・生後 1 ヶ月
    expect(all.ids).toHaveLength(28);
    expect(all.ids.at(0)).toBe("cat-1-birthday-2026-12-10");
    expect(all.ids.at(-1)).toBe("cat-1-birthday-2026-11-10");

    const forward: string[][] = [];
    let after: string | null = null;
    for (let page = await read({ first: 10 }); ; ) {
      expect(page.pageInfo.hasPreviousPage).toBe(after !== null);
      expect(page.totalCount).toBe(28);
      forward.push(page.ids);
      if (!page.pageInfo.hasNextPage) {
        break;
      }
      after = page.pageInfo.endCursor;
      page = await read({ first: 10, after });
    }
    expect(forward.map((ids) => ids.length)).toEqual([10, 10, 8]);
    expect(forward.flat()).toEqual(all.ids);

    const backward: string[][] = [];
    let before: string | null = null;
    for (let page = await read({ first: undefined, last: 10 }); ; ) {
      expect(page.pageInfo.hasNextPage).toBe(before !== null);
      backward.unshift(page.ids);
      if (!page.pageInfo.hasPreviousPage) {
        break;
      }
      before = page.pageInfo.startCursor;
      page = await read({ first: undefined, last: 10, before });
    }
    expect(backward.map((ids) => ids.length)).toEqual([8, 10, 10]);
    expect(backward.flat()).toEqual(all.ids);
  });

  it("種別・日付で絞れる", async () => {
    await db
      .update(cats)
      .set({ birthDate: "2025-12-10" })
      .where(eq(cats.id, "cat-1"));
    await insertAllRecords("cat-1", "a", "2026-12-10");
    await insertAllRecords("cat-1", "b", "2026-12-11");

    const day = { from: "2026-12-10", to: "2026-12-10" };
    expect(
      await read({ ...day, types: ["POOP", "MEDICATION_DOSE", "BIRTHDAY"] }),
    ).toMatchObject({
      ids: ["cat-1-birthday-2026-12-10", "a-medicationDose", "a-poop"],
      totalCount: 3,
      calendar: [
        { date: "2026-12-10", types: ["BIRTHDAY", "POOP", "MEDICATION_DOSE"] },
      ],
    });
    expect(await read({ ...day, types: [] })).toMatchObject({
      ids: [],
      totalCount: 0,
      calendar: [],
    });
  });

  it("記念日は、to を省略すると今日まで、指定するとその日まで返す", async () => {
    await db
      .update(cats)
      .set({ adoptedAt: "2024-12-25" })
      .where(eq(cats.id, "cat-1"));

    expect((await read()).ids).toEqual([
      "cat-1-adoption-2025-12-25",
      "cat-1-adoption-2024-12-25",
    ]);
    expect((await read({ from: "2025-01-01", to: "2027-12-25" })).ids).toEqual([
      "cat-1-adoption-2027-12-25",
      "cat-1-adoption-2026-12-25",
      "cat-1-adoption-2025-12-25",
    ]);
    // 遠い未来を指定されても、数を限って返す
    expect(
      (await read({ to: "9999-12-31", first: 1 })).totalCount,
    ).toBeLessThanOrEqual(101);
  });

  it("メモリーへ移した猫は、メモリーへ移した日までを返す", async () => {
    await db
      .update(cats)
      .set({ birthDate: "2020-12-11", memorialDate: "2026-12-10" })
      .where(eq(cats.id, "memorial"));
    await insertAllRecords("memorial", "a", "2026-12-10");
    await insertAllRecords("memorial", "b", "2026-12-11");

    const { ids, totalCount, calendar } = await read({
      catId: "memorial",
      from: "2026-12-01",
      to: "2026-12-31",
    });

    expect(ids[0]).toBe("memorial-memorial-2026-12-10");
    expect(ids).toHaveLength(14);
    expect(ids.some((id: string) => id.startsWith("b-"))).toBe(false);
    expect(totalCount).toBe(14);
    expect(calendar.map(({ date }: { date: string }) => date)).toEqual([
      "2026-12-10",
    ]);
  });

  it("中身は記録ごとの型で返す。画面のすべての項目を読んでも、上限に収まる", async () => {
    await db
      .update(cats)
      .set({ birthDate: "2025-12-10", adoptedAt: "2026-12-10" })
      .where(eq(cats.id, "cat-1"));
    await insertAllRecords("cat-1", "a", "2026-12-10");
    const CONTRIBUTIONS =
      "contributions { contributors { userName iconMediaAssetId } history { action } }";
    const MEDIA = "media { id kind url thumbnailUrl }";

    const { data, errors } = await execute(`{ cat(id: "cat-1") {
      timelineCalendar(from: "2026-11-01", to: "2027-01-31") { date types }
      timeline(first: 20, from: "2026-12-10") { totalCount edges { node {
        id type occurredDate occurredTime
        record {
          __typename
          ... on TimelineBirthday { ageMonths }
          ... on TimelineAdoption { years }
          ... on TimelineMemorial { date }
          ... on FeedingRecord { id mode memo ${CONTRIBUTIONS}
            items { id estimatedIntakeG estimatedKcal foodProduct { id name image { url } } } }
          ... on PoopRecord { id consistency hasBlood hasForeignObject ${MEDIA} ${CONTRIBUTIONS} }
          ... on WeightRecord { id catWeightKg bcs memo ${CONTRIBUTIONS} }
          ... on VomitRecord { id hasBlood hasForeignObject ${MEDIA} ${CONTRIBUTIONS} }
          ... on WaterRecord { id suppliedAmountMl estimatedIntakeMl ${CONTRIBUTIONS} }
          ... on ShampooRecord { id memo ${CONTRIBUTIONS} }
          ... on BrushingRecord { id durationMinutes memo ${CONTRIBUTIONS} }
          ... on CleaningRecord { id cleaningTarget { id name } memo ${CONTRIBUTIONS} }
          ... on Symptom { id symptomType status hospitalVisitId ${MEDIA} ${CONTRIBUTIONS} }
          ... on MedicationDose { id wasAdministered medication { id name } ${CONTRIBUTIONS} }
          ... on HospitalVisit { id reason symptomId ${MEDIA} ${CONTRIBUTIONS} }
          ... on Expense { id category amountYen ${MEDIA} ${CONTRIBUTIONS} }
          ... on MemoRecord { id content labels { id name } ${MEDIA} ${CONTRIBUTIONS} }
        }
      } } }
    } }`);

    expect(errors).toBe(undefined);
    const records = data.cat.timeline.edges.map(
      ({ node }: { node: { record: object } }) => node.record,
    );
    expect(records).toHaveLength(15);
    expect(records).toEqual(
      expect.arrayContaining([
        { __typename: "TimelineAdoption", years: 0 },
        { __typename: "TimelineBirthday", ageMonths: 12 },
        expect.objectContaining({
          __typename: "FeedingRecord",
          items: [
            expect.objectContaining({
              estimatedKcal: 100,
              foodProduct: { id: "a-food", name: "カリカリ", image: null },
            }),
          ],
        }),
        expect.objectContaining({
          __typename: "MedicationDose",
          medication: { id: "a-medication", name: "せき止め" },
        }),
        expect.objectContaining({
          __typename: "CleaningRecord",
          cleaningTarget: { id: "a-target", name: "猫砂" },
        }),
        expect.objectContaining({ __typename: "Expense", amountYen: 1000 }),
      ]),
    );
  });

  it("参照できない猫は、存在しない猫と同じ応答にする", async () => {
    const [other, none] = await Promise.all(
      ["other", "none"].map((catId) => execute(PAGE, { catId })),
    );

    expect(errorCodeOf(other)).toBe("NOT_FOUND");
    expect(other.errors?.[0].message).toBe(none.errors?.[0].message);
  });

  it("猫が増えても、D1 への往復は増えない", async () => {
    const readAll = () =>
      execute(`{ cats {
        timeline(first: 5) { totalCount edges { node { id } } }
        timelineCalendar { date }
      } }`);
    await insertAllRecords("cat-1", "a", "2026-12-10");
    queries.length = 0;
    expect((await readAll()).errors).toBe(undefined);
    const queryCount = queries.length;

    await db.insert(cats).values({
      id: "cat-2",
      name: "みけ",
      sex: "female",
      householdId: "house-1",
      memorialDate: "2026-12-20",
    });
    await insertAllRecords("cat-2", "b", "2026-12-10");
    queries.length = 0;
    const { data } = await readAll();

    expect(queries).toHaveLength(queryCount);
    expect(
      data.cats.map(
        ({ timeline }: { timeline: { totalCount: number } }) =>
          timeline.totalCount,
      ),
    ).toContain(14);
  });
});
