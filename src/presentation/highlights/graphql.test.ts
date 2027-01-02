// @vitest-environment node
import { eq, inArray, sql } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  brushingRecords,
  cats,
  cleaningRecords,
  cleaningTargets,
  expenseRecordCats,
  expenseRecordHospitalVisits,
  expenseRecords,
  feedingRecordItems,
  feedingRecords,
  feedingSchedules,
  foodProducts,
  hospitalVisits,
  householdMembers,
  medicationDoses,
  medications,
  memoLabels,
  memoRecordLabels,
  memoRecords,
  notificationSettings,
  poopRecords,
  RECORD_CHANGE_LOG_RECORD_TYPES,
  recordChangeLogs,
  type SymptomStatus,
  shampooRecords,
  symptoms,
  type User,
  vomitRecords,
  waterRecords,
  weightRecords,
} from "@/db/schema";
import { createTestDb, type TestDb } from "@/db/testing/testDb";
import { SHAMPOO_HIGHLIGHTS } from "@/domain/highlights/cards/shampoo";
import { errorCodeOf, executeGraphql } from "@/testing/graphql/executeGraphql";
import { insertHouseholds } from "@/testing/graphql/fixtures";
import { HighlightCardFieldsFragmentDoc } from "./highlights.generated";

vi.mock("@/db/client", () => import("@/db/testing/testDb"));

let db: TestDb;
let queries: string[];
let user: User;

beforeEach(async () => {
  // 日本時間の 2026-12-22 08:00。UTC ではまだ前の日
  vi.useFakeTimers({
    now: new Date("2026-12-21T23:00:00Z"),
    toFake: ["Date"],
  });
  ({ db, queries } = await createTestDb());
  ({ user } = await insertHouseholds(db));
});

afterEach(() => {
  vi.useRealTimers();
});

const insertShampoos = (
  catId: string,
  dates: string[],
  values: Partial<typeof shampooRecords.$inferInsert> = {},
) =>
  db.insert(shampooRecords).values(
    dates.map((date) => ({
      catId,
      performedAt: new Date(`${date}T20:00:00Z`),
      ...values,
    })),
  );

/** `date` の 19 時に、`kcal` ずつ食べたごはんの記録。null は、量のわからない記録 */
async function insertFeedings(
  catId: string,
  feedings: [date: string, kcal: number | null][],
  values: Partial<typeof feedingRecords.$inferInsert> = {},
  itemValues: Partial<typeof feedingRecordItems.$inferInsert> = {},
  foodProductId = "dry",
) {
  await db
    .insert(foodProducts)
    .values({
      id: foodProductId,
      householdId: "house-1",
      name: foodProductId,
      kcalPer100g: 400,
      packageAmountG: 500,
      nutritionType: "complete",
      textureType: "dry",
    })
    .onConflictDoNothing();
  for (const [date, kcal] of feedings) {
    const [{ id }] = await db
      .insert(feedingRecords)
      .values({ catId, occurredAt: new Date(`${date}T19:00:00Z`), ...values })
      .returning();
    await db.insert(feedingRecordItems).values({
      feedingRecordId: id,
      foodProductId,
      estimatedIntakeG: kcal === null ? null : kcal / 4,
      estimatedKcal: kcal,
      ...itemValues,
    });
  }
}

const insertPoops = (
  dates: string[],
  { catId = "cat-1", ...values }: Partial<typeof poopRecords.$inferInsert>,
) =>
  db.insert(poopRecords).values(
    dates.map((date) => ({
      catId,
      occurredAt: new Date(`${date}Z`),
      consistency: "normal" as const,
      ...values,
    })),
  );

/** 実際の日時 `createdAt` に付けた、1 月 10 日のうんちの記録を `count` 件 */
const insertManyPoops = (count: number, createdAt: string) =>
  db.run(sql`
    WITH RECURSIVE numbers(n) AS (
      SELECT 1 UNION ALL SELECT n + 1 FROM numbers WHERE n < ${count}
    )
    INSERT INTO ${poopRecords} (id, cat_id, occurred_at, consistency, created_at)
    SELECT lower(hex(randomblob(16))), 'cat-1', unixepoch('2026-01-10'), 'normal', unixepoch(${createdAt})
    FROM numbers
  `);

/** 作成の履歴がまだない、すべての記録に、`userId` の人が作成した履歴を付ける */
async function insertCreateLogs(
  userId: string,
  values: Partial<typeof recordChangeLogs.$inferInsert> = {},
) {
  const tables = {
    feeding_record: feedingRecords,
    poop_record: poopRecords,
    weight_record: weightRecords,
    vomit_record: vomitRecords,
    water_record: waterRecords,
    shampoo_record: shampooRecords,
    brushing_record: brushingRecords,
    cleaning_record: cleaningRecords,
    symptom: symptoms,
    medication: medications,
    medication_dose: medicationDoses,
    hospital_visit: hospitalVisits,
    memo_record: memoRecords,
    expense: expenseRecords,
  };
  const logs = await db
    .select({ recordId: recordChangeLogs.recordId })
    .from(recordChangeLogs)
    .where(eq(recordChangeLogs.action, "create"));
  const loggedIds = new Set(logs.map(({ recordId }) => recordId));
  for (const recordType of RECORD_CHANGE_LOG_RECORD_TYPES) {
    const table = tables[recordType];
    const records = await db.select({ id: table.id }).from(table);
    for (const { id } of records.filter(({ id }) => !loggedIds.has(id))) {
      await db.insert(recordChangeLogs).values({
        recordType,
        recordId: id,
        action: "create",
        userId,
        ...values,
      });
    }
  }
}

const insertVomits = (
  dates: string[],
  values: Partial<typeof vomitRecords.$inferInsert> = {},
) =>
  db.insert(vomitRecords).values(
    dates.map((date) => ({
      catId: "cat-1",
      occurredAt: new Date(`${date}Z`),
      ...values,
    })),
  );

/** `changes`（実際の日時と状態）のとおりに状態を変えた症状。発症は `onsetDate` の 9 時 */
async function insertSymptom(
  symptomType: string,
  onsetDate: string,
  changes: [at: string, status: SymptomStatus][],
  values: Partial<typeof symptoms.$inferInsert> = {},
) {
  const id = crypto.randomUUID();
  await db.insert(symptoms).values({
    id,
    catId: "cat-1",
    symptomType,
    onsetAt: new Date(`${onsetDate}T09:00:00Z`),
    status: changes.at(-1)?.[1] ?? "ongoing",
    ...values,
  });
  if (changes.length === 0) {
    return id;
  }
  await db.insert(recordChangeLogs).values(
    changes.map(([at, symptomStatus], index) => ({
      recordType: "symptom" as const,
      recordId: id,
      action: index === 0 ? ("create" as const) : ("update" as const),
      userId: user.id,
      symptomStatus,
      createdAt: new Date(at),
    })),
  );
  return id;
}

/** 12 月 1 日に始めた、終了予定日のない、1 日 1 回の薬。`doseDates` の 8 時にあげた */
async function insertMedication(
  doseDates: string[],
  values: Partial<typeof medications.$inferInsert> = {},
  doseValues: Partial<typeof medicationDoses.$inferInsert> = {},
) {
  const id = crypto.randomUUID();
  const catId = values.catId ?? "cat-1";
  await db.insert(medications).values({
    id,
    catId,
    name: "目薬",
    doseAmount: "1滴",
    dosesPerDay: 1,
    startDate: "2026-12-01",
    ...values,
  });
  if (doseDates.length > 0) {
    await insertDoses(id, doseDates, { catId, ...doseValues });
  }
  return id;
}

const insertDoses = (
  medicationId: string,
  dates: string[],
  values: Partial<typeof medicationDoses.$inferInsert> = {},
) =>
  db.insert(medicationDoses).values(
    dates.map((date) => ({
      medicationId,
      catId: "cat-1",
      occurredAt: new Date(`${date}T08:00:00Z`),
      ...values,
    })),
  );

/** `date` の 19 時に、`intakeMl` ずつ飲んだ水の記録。null は、残量のない記録 */
/** `date` の 10 時の通院。`expense` を渡すと、病院代をひもづける */
async function insertHospitalVisit(
  date: string,
  {
    catId = "cat-1",
    reason = "定期検診",
    ...values
  }: Partial<typeof hospitalVisits.$inferInsert> = {},
  expense?: Partial<typeof expenseRecords.$inferInsert>,
) {
  const visitedAt = new Date(`${date}T10:00:00Z`);
  const [{ id }] = await db
    .insert(hospitalVisits)
    .values({ catId, visitedAt, reason, ...values })
    .returning();
  if (expense) {
    const [{ id: expenseRecordId }] = await db
      .insert(expenseRecords)
      .values({
        householdId: "house-1",
        spentAt: visitedAt,
        amountYen: 5000,
        category: "hospital",
        ...expense,
      })
      .returning();
    await db
      .insert(expenseRecordHospitalVisits)
      .values({ expenseRecordId, hospitalVisitId: id });
  }
}

/** 家 1 の、`catIds` のねこの支出。ご飯の分類を、`values` で変える */
async function insertExpense(
  date: string,
  amountYen: number,
  catIds: string[] = ["cat-1"],
  values: Partial<typeof expenseRecords.$inferInsert> = {},
) {
  const [{ id }] = await db
    .insert(expenseRecords)
    .values({
      householdId: "house-1",
      spentAt: new Date(`${date}T00:00:00Z`),
      amountYen,
      category: "food",
      ...values,
    })
    .returning();
  if (catIds.length > 0) {
    await db
      .insert(expenseRecordCats)
      .values(catIds.map((catId) => ({ expenseRecordId: id, catId })));
  }
}

const insertBrushings = (
  dates: string[],
  values: Partial<typeof brushingRecords.$inferInsert> = {},
) =>
  db.insert(brushingRecords).values(
    dates.map((date) => ({
      catId: "cat-1",
      performedAt: new Date(`${date}T20:00:00Z`),
      ...values,
    })),
  );

/** 7 日ごとの掃除対象。`dates` の 20 時に掃除した */
async function insertCleaningTarget(
  name: string,
  dates: string[],
  values: Partial<typeof cleaningTargets.$inferInsert> = {},
) {
  const id = values.id ?? name;
  const catId = values.catId ?? "cat-1";
  await db
    .insert(cleaningTargets)
    .values({ id, catId, name, frequencyValue: 7, ...values });
  if (dates.length > 0) {
    await insertCleanings(id, dates, { catId });
  }
}

const insertCleanings = (
  cleaningTargetId: string,
  dates: string[],
  values: Partial<typeof cleaningRecords.$inferInsert> = {},
) =>
  db.insert(cleaningRecords).values(
    dates.map((date) => ({
      cleaningTargetId,
      catId: "cat-1",
      performedAt: new Date(`${date}T20:00:00Z`),
      ...values,
    })),
  );

async function insertWaters(
  waters: [date: string, intakeMl: number | null][],
  values: Partial<typeof waterRecords.$inferInsert> = {},
) {
  for (const [date, estimatedIntakeMl] of waters) {
    await db.insert(waterRecords).values({
      catId: "cat-1",
      occurredAt: new Date(`${date}T19:00:00Z`),
      measurementMethod: "scale",
      suppliedAmountMl: 200,
      estimatedIntakeMl,
      ...values,
    });
  }
}

/** `date` の 19 時に量った体重の記録 */
const insertWeights = (
  weights: [date: string, catWeightKg: number][],
  values: Partial<typeof weightRecords.$inferInsert> = {},
) =>
  db.insert(weightRecords).values(
    weights.map(([date, catWeightKg]) => ({
      catId: "cat-1",
      occurredAt: new Date(`${date}T19:00:00Z`),
      inputMethod: "direct" as const,
      catWeightKg,
      ...values,
    })),
  );

/** `from` からの 7 日間の、同じ量の記録 */
const weekFrom = (from: string, amount: number): [string, number][] =>
  Array.from({ length: 7 }, (_, index) => [
    new Date(Date.parse(from) + index * 24 * 60 * 60 * 1000)
      .toISOString()
      .slice(0, 10),
    amount,
  ]);

/** 73 日・67 日あいているため、ふだんの間隔は 70 日。きょうは、最後のシャンプーから 44 日 */
const DATES = ["2026-06-21", "2026-09-02", "2026-11-08"];

/** シャンプーの時期の通知を、前回から 1 か月たったら出す設定 */
const enableElapsed = (catId: string, isEnabled = true) =>
  db.insert(notificationSettings).values({
    catId,
    kind: "shampoo_elapsed",
    isEnabled,
    params: { months: 1 },
  });

/**
 * `date`（日時を表す文字列）のメモ。`labels` のラベルが家になければ、書いた順に作る。
 * 日付を残さないメモは `date` に null を渡し、`createdAt` に実際の日時を入れる
 */
async function insertMemo(
  date: string | null,
  labels: string[] = [],
  values: Partial<typeof memoRecords.$inferInsert> = {},
) {
  const id = values.id ?? crypto.randomUUID();
  await db.insert(memoRecords).values({
    catId: "cat-1",
    recordedAt: date === null ? null : new Date(`${date}Z`),
    content: `${date}のメモ`,
    ...values,
    id,
  });
  for (const name of labels) {
    const [{ count }] = await db
      .select({ count: sql<number>`count(*)` })
      .from(memoLabels);
    await db
      .insert(memoLabels)
      .values({
        id: name,
        householdId: "house-1",
        name,
        createdAt: new Date(count * 1000),
      })
      .onConflictDoNothing();
    await db
      .insert(memoRecordLabels)
      .values({ memoRecordId: id, memoLabelId: name });
  }
}

/** メモを引用するカードの、文・本文・日付とラベル */
async function readMemoCards(catId = "cat-1") {
  const { data, errors } = await executeGraphql(
    user,
    `query ($catId: ID!) { cat(id: $catId) { highlights {
      text
      chart { ... on HighlightMemoChart { body caption } }
    } } }`,
    { catId },
  );
  expect(errors).toBe(undefined);
  return data.cat.highlights
    .filter(({ chart }: { chart: { body?: string } }) => chart?.body)
    .map(
      ({
        text,
        chart,
      }: {
        text: string;
        chart: { body: string; caption: string };
      }) => [text, chart.body, chart.caption],
    );
}

async function readTexts(catId = "cat-1", args = ""): Promise<string[]> {
  const { data, errors } = await executeGraphql(
    user,
    `query ($catId: ID!) { cat(id: $catId) { highlights${args} { text } } }`,
    { catId },
  );
  expect(errors).toBe(undefined);
  return data.cat.highlights.map(({ text }: { text: string }) => text);
}

/** 指定した種類のカードの、文と縦棒の値。出ていなければ undefined */
async function readColumns(kind: string) {
  const { data, errors } = await executeGraphql(
    user,
    `{ cat(id: "cat-1") { highlights {
      kind
      text
      chart { ... on HighlightColumnChart { columns { valueText } } }
    } } }`,
  );
  expect(errors).toBe(undefined);
  const highlight = data.cat.highlights.find(
    (item: { kind: string }) => item.kind === kind,
  );
  return (
    highlight && [
      highlight.text,
      highlight.chart.columns.map(
        ({ valueText }: { valueText: string | null }) => valueText,
      ),
    ]
  );
}

/** 指定した種類のカードの、日ごとの帯で印のある日付。出ていなければ undefined */
async function readMarkedDates(kind: string): Promise<string[] | undefined> {
  const { data, errors } = await executeGraphql(
    user,
    `{ cat(id: "cat-1") { highlights {
      kind
      chart { ... on HighlightDayChart { days { date isMarked } } }
    } } }`,
  );
  expect(errors).toBe(undefined);
  const highlight = data.cat.highlights.find(
    (item: { kind: string }) => item.kind === kind,
  );
  return highlight?.chart.days
    .filter(({ isMarked }: { isMarked: boolean }) => isMarked)
    .map(({ date }: { date: string }) => date);
}

const ELAPSED_TEXT = "前回のシャンプーから、44日たちました。";
const YEAR_COUNT_TEXT = "ことしは3回シャンプーしました。";
const USUAL_INTERVAL_TEXT = "平均70日ごとに、シャンプーしています。";

describe("Cat.highlights", () => {
  it("種類・まとまり・もとになる記録・文・グラフを、見せたい順に返す", async () => {
    await insertShampoos("cat-1", DATES);
    await enableElapsed("cat-1");

    const { data, errors } = await executeGraphql(
      user,
      `{ cat(id: "cat-1") { highlights { group ...HighlightCardFields } } }
      ${HighlightCardFieldsFragmentDoc}`,
    );

    expect(errors).toBe(undefined);
    const shampoo = { recordTypes: ["SHAMPOO"] };
    expect(data.cat.highlights).toMatchObject([
      {
        ...shampoo,
        kind: "shampooElapsed",
        group: "MILESTONE",
        text: ELAPSED_TEXT,
        chart: {
          __typename: "HighlightProgressChart",
          endLabel: "いつも 70日",
        },
      },
      {
        ...shampoo,
        kind: "shampooYearCount",
        group: "HABIT",
        text: YEAR_COUNT_TEXT,
        chart: { __typename: "HighlightColumnChart", average: null },
      },
      {
        ...shampoo,
        kind: "shampooUsualInterval",
        group: "HABIT",
        text: USUAL_INTERVAL_TEXT,
        chart: {
          __typename: "HighlightComparisonChart",
          groups: [{ bars: [{ valueText: "67日" }, { valueText: "73日" }] }],
        },
      },
    ]);
  });

  it("first で、先頭の何件かだけを読める", async () => {
    await insertShampoos("cat-1", DATES);

    expect(await readTexts("cat-1", "(first: 1)")).toEqual([YEAR_COUNT_TEXT]);
    expect(await readTexts("cat-1", "(first: 10)")).toEqual([
      YEAR_COUNT_TEXT,
      USUAL_INTERVAL_TEXT,
    ]);
    const { data, errors } = await executeGraphql(
      user,
      `{ cat(id: "cat-1") { id highlights(first: 0) { text } } }`,
    );
    expect(errors?.[0].extensions).toEqual({
      code: "BAD_USER_INPUT",
      fieldErrors: { first: ["件数は 1 以上で指定してください"] },
    });
    // ハイライトを読めなくても、ねこのほかの項目は返す
    expect(data.cat).toEqual({ id: "cat-1", highlights: null });
  });

  it("日付は日本時間で数え、日付が変わると出すカードも変わる", async () => {
    await insertShampoos("cat-1", ["2026-11-22"]);
    await enableElapsed("cat-1");

    expect(await readTexts()).toEqual([
      "前回のシャンプーから、30日たちました。",
    ]);
    // 日本時間の 2026-12-21 23:59。設定した 1 か月に、あと 1 日足りない
    vi.setSystemTime(new Date("2026-12-21T14:59:00Z"));
    expect(await readTexts()).toEqual([]);
  });

  it("通知の設定がなければ既定の 2 か月で数え、オフなら出さない", async () => {
    await insertShampoos("cat-1", ["2026-10-22"]);
    expect(await readTexts()).toEqual([
      "前回のシャンプーから、61日たちました。",
    ]);

    await enableElapsed("cat-1", false);
    expect(await readTexts()).toEqual([]);
  });

  it("削除した記録・先の日付の記録は数えない", async () => {
    await insertShampoos("cat-1", DATES);
    await insertShampoos("cat-1", ["2026-12-01"], { deletedAt: new Date() });
    await insertShampoos("cat-1", ["2026-12-23"]);

    expect(await readTexts()).toEqual([YEAR_COUNT_TEXT, USUAL_INTERVAL_TEXT]);
  });

  it("ごはんの記録は、きのうまでの分を読む。削除したもの・別のねこのものは数えない", async () => {
    const STREAK_TEXT = "30日続けて、記録しています。";
    const USUAL_TIME_TEXT = "夜7時ごろに食べています。";
    await insertFeedings("cat-1", [
      // 3 週前の最初の日（11 月 24 日）より前は数えない
      ["2026-11-23", 9000],
      ...weekFrom("2026-11-24", 240),
      ...weekFrom("2026-12-01", 232),
      ...weekFrom("2026-12-08", 228),
      ...weekFrom("2026-12-15", 200),
      // 途中のきょう・先の日付
      ["2026-12-22", 8],
      ["2026-12-23", 9000],
    ]);
    await insertFeedings("cat-1", [["2026-12-20", 9000]], {
      deletedAt: new Date(),
    });
    await insertFeedings("memorial", [["2026-12-20", 9000]]);

    expect(await readTexts()).toEqual([
      "カロリーが、3週続けて減っています。",
      STREAK_TEXT,
      USUAL_TIME_TEXT,
    ]);
    expect(await readColumns("feedingCalorieTrend")).toEqual([
      "カロリーが、3週続けて減っています。",
      ["240kcal", "232kcal", "228kcal", "200kcal"],
    ]);

    // 量のわからない記録がある日は、日ごと除く
    await insertFeedings("cat-1", [
      ["2026-12-21", null],
      ["2026-12-20", null],
    ]);
    expect(await readTexts()).toHaveLength(3);
    await insertFeedings("cat-1", [["2026-12-19", null]]);
    // 日付・時刻だけを使うカードでは、除かない
    expect(await readTexts()).toEqual([STREAK_TEXT, USUAL_TIME_TEXT]);
  });

  it("ごはんの残した量は、あいまいモードでは推定して読む", async () => {
    const days = Array.from(
      { length: 5 },
      (_, index) => `2026-12-${17 + index}`,
    );
    // 厳格モードは 2 日、あいまいモードは 3 日
    await insertFeedings(
      "cat-1",
      days.slice(0, 2).map((date) => [date, 200]),
      {},
      { leftoverAmountG: 4 },
    );
    await insertFeedings(
      "cat-1",
      days.slice(2).map((date) => [date, 200]),
      { mode: "approximate", givenAmountRate: 5, leftoverRate: 10 },
      { givenAmountLevel: "normal", leftoverLevel: "little", baseAmount: 40 },
    );

    expect(await readTexts()).toEqual([
      "カロリーは、1日平均200kcalです。",
      "残した量は、1日平均4gです。",
    ]);
  });

  it("ごはんの月ごとのカロリーは、きのうまでの 1 年を、日ごとに足してから平均する", async () => {
    const daysOf = (month: string, kcal: number, firstDay = 1) =>
      Array.from({ length: 5 }, (_, index): [string, number] => [
        `${month}-${String(firstDay + index).padStart(2, "0")}`,
        kcal,
      ]);
    await insertFeedings("cat-1", [
      ...daysOf("2026-01", 210),
      // 1 日に 2 回食べた月
      ...daysOf("2026-02", 100),
      ...daysOf("2026-02", 130),
      ...daysOf("2026-07", 200),
      ...daysOf("2026-08", 205),
      ...daysOf("2026-09", 215),
      // きのうまでの 4 日と、途中のきょう
      ...daysOf("2026-12", 9000, 18),
    ]);
    // 5 か月分しかない
    expect(await readColumns("feedingTopMonth")).toBe(undefined);

    await insertFeedings("cat-1", [["2026-12-17", 9000]], {
      deletedAt: new Date(),
    });
    await insertFeedings("memorial", daysOf("2026-10", 9000));
    expect(await readColumns("feedingTopMonth")).toBe(undefined);

    // 保管庫に移した商品の記録も数える
    await insertFeedings("cat-1", daysOf("2026-11", 220), {}, {}, "archived");
    await db
      .update(foodProducts)
      .set({ archivedAt: new Date() })
      .where(eq(foodProducts.id, "archived"));
    // 量のわからない記録がある日は、その日のほかの記録も数えない
    await insertFeedings("cat-1", [
      ["2026-11-20", 9000],
      ["2026-11-20", null],
    ]);
    expect(await readColumns("feedingTopMonth")).toEqual([
      "この1年は、2月のカロリーがいちばん多めでした。",
      [
        "210kcal",
        "230kcal",
        ...Array(4).fill(null),
        "200kcal",
        "205kcal",
        "215kcal",
        null,
        "220kcal",
        null,
      ],
    ]);
  });

  it("日ごとのカロリーは、きのうまでの 90 日を、記録と合計に分けて読む", async () => {
    const read = async () =>
      (await readTexts()).filter((text) => text.startsWith("嘔吐した日は"));
    const TEXT = "嘔吐した日は、カロリーが平均100kcal少なめでした。";
    // 90 日前と、記録で読む 30 日の境目（11 月 22 日）の前後
    const vomitDays = ["2026-09-23", "2026-11-21", "2026-11-22"];
    await insertVomits(vomitDays.map((date) => `${date}T08:00:00`));
    await insertFeedings("cat-1", [
      ...vomitDays.map((date): [string, number] => [date, 100]),
      // 1 日に 2 回食べた日と、1 回の日
      ["2026-10-01", 80],
      ["2026-10-01", 120],
      ["2026-10-02", 200],
      ["2026-10-03", 200],
      ["2026-12-20", 200],
    ]);
    // 量のわからない記録がある日・削除した記録・別のねこの記録は数えない
    await insertFeedings("cat-1", [
      ["2026-10-04", 200],
      ["2026-10-04", null],
    ]);
    await insertFeedings("cat-1", [["2026-10-05", 200]], {
      deletedAt: new Date(),
    });
    await insertFeedings("memorial", [["2026-10-06", 200]]);
    expect(await read()).toEqual([]);

    await insertFeedings("cat-1", [["2026-10-07", 200]]);
    expect(await read()).toEqual([TEXT]);

    // 91 日前になると、嘔吐した日が 2 日になる
    vi.setSystemTime(new Date("2026-12-22T23:00:00Z"));
    expect(await read()).toEqual([]);
  });

  it("嘔吐の前に、最後に食べたごはんの日時を読む", async () => {
    const read = async () =>
      (await readTexts()).filter((text) => text.includes("1時間以内"));
    // ごはんは 19 時
    await insertVomits([
      "2026-12-01T19:30:00",
      "2026-12-02T19:30:00",
      "2026-12-03T19:30:00",
    ]);
    // 食べた量がわからなくても、食べたとみなす
    await insertFeedings("cat-1", [["2026-12-01", null]]);
    // すべて残したもの・削除したもの・別のねこのもの・嘔吐の後のものは、数えない
    await insertFeedings("cat-1", [["2026-12-02", 0]]);
    await insertFeedings("cat-1", [["2026-12-02", 200]], {
      deletedAt: new Date(),
    });
    await insertFeedings("memorial", [["2026-12-02", 200]]);
    await insertFeedings("cat-1", [["2026-12-02", 200]], {
      occurredAt: new Date("2026-12-02T19:31:00Z"),
    });
    expect(await read()).toEqual([]);

    // いくつもあれば、いちばん新しいもの
    await insertFeedings("cat-1", [["2026-12-03", 200]]);
    await insertFeedings("cat-1", [["2026-12-03", 200]], {
      occurredAt: new Date("2026-12-03T08:00:00Z"),
    });
    expect(await read()).toEqual([
      "嘔吐した3回のうち2回は、ごはんから1時間以内でした。",
    ]);
  });

  it("ごはんの時間は、ねこのいる家のものを読む", async () => {
    // 量がわからなくても、記録があることはわかる
    await insertFeedings("cat-1", [["2026-12-19", null]]);
    await db.insert(feedingSchedules).values({
      householdId: "house-2",
      time: "19:00",
    });
    expect(await readTexts()).toEqual([]);

    await db.insert(feedingSchedules).values({
      householdId: "house-1",
      time: "19:00",
    });
    expect(await readTexts()).toEqual([
      "夜ごはんの記録が、2日続けてありません。",
    ]);
  });

  it("はじめて記録したごはん商品を、ねこごとに 14 日間だけ数える", async () => {
    const insertProduct = (
      foodProductId: string,
      dates: string[],
      { catId = "cat-1", ...values }: { catId?: string; deletedAt?: Date } = {},
    ) =>
      insertFeedings(
        catId,
        dates.map((date) => [date, null]),
        values,
        {},
        foodProductId,
      );
    const readNewProducts = async () =>
      (await readTexts()).filter((text) => text.includes("を始めて"));
    // きょうまでの 14 日間は、12 月 9 日から
    await insertProduct("前から", ["2026-10-01", "2026-12-21"]);
    await insertProduct("15日前から", ["2026-12-08", "2026-12-21"]);
    expect(await readNewProducts()).toEqual([]);

    await insertProduct("14日前から", ["2026-12-09", "2026-12-20"]);
    expect(await readNewProducts()).toEqual([
      "「14日前から」を始めて14日です。",
    ]);

    // 前の記録を削除したもの・別のねこだけが食べていたものは、はじめてと数える
    await insertProduct("削除", ["2026-11-01"], { deletedAt: new Date() });
    await insertProduct("削除", ["2026-12-10", "2026-12-21"]);
    expect(await readNewProducts()).toEqual(["「削除」を始めて13日です。"]);
    await insertProduct("別のねこ", ["2026-11-01"], { catId: "memorial" });
    await insertProduct("別のねこ", ["2026-12-11", "2026-12-21"]);
    expect(await readNewProducts()).toEqual(["「別のねこ」を始めて12日です。"]);
    // 先の日付の記録は数えない
    await insertProduct("先の日付", ["2026-12-23"]);
    expect(await readNewProducts()).toEqual(["「別のねこ」を始めて12日です。"]);
  });

  it("はじめてのごはん商品は、最近もあげているときだけ伝え、あげた日に印を付ける", async () => {
    const insertProduct = (
      dates: string[],
      { catId = "cat-1", ...values }: { catId?: string; deletedAt?: Date } = {},
    ) =>
      insertFeedings(
        catId,
        dates.map((date) => [date, null]),
        values,
        {},
        "スープ",
      );
    const readFedDates = () => readMarkedDates("feedingNewFoodProduct");
    await insertFeedings("cat-1", [["2026-10-01", null]]);

    // 削除した記録・別のねこの記録・先の日付の記録では、続けていると数えない
    await insertProduct(["2026-12-15", "2026-12-18"]);
    await insertProduct(["2026-12-21"], { deletedAt: new Date() });
    await insertProduct(["2026-12-21"], { catId: "memorial" });
    await insertProduct(["2026-12-23"]);
    expect(await readFedDates()).toBe(undefined);

    // 同じ日に 2 回あげても、1 日と数える
    await insertProduct(["2026-12-20", "2026-12-20"]);
    expect(await readFedDates()).toEqual([
      "2026-12-15",
      "2026-12-18",
      "2026-12-20",
    ]);
  });

  it("ごはん商品の名前と種類を、きのうまでの 30 日の記録から読む。保管庫に移した商品も数える", async () => {
    const insertProduct = (id: string, date: string, kcal: number) =>
      insertFeedings("cat-1", [[date, kcal]], {}, {}, id);
    // はじめての商品として伝えないよう、前からあげていたことにする
    await insertProduct("ドライ", "2026-10-01", 80);
    await insertProduct("ドライ", "2026-12-21", 80);
    await insertProduct("前のスープ", "2026-11-21", 9000);
    expect(await readTexts()).toEqual([]);

    await insertProduct("スープ", "2026-11-22", 20);
    await db
      .update(foodProducts)
      .set({
        textureType: "soup",
        nutritionType: "general",
        archivedAt: new Date(),
      })
      .where(eq(foodProducts.id, "スープ"));
    expect(await readTexts()).toEqual([
      "カロリーの8割が、ドライフードです。",
      "カロリーの8割が、総合栄養食です。",
      "カロリーがいちばん多いのは「ドライ」です。",
    ]);
  });

  it("うんちの記録は、きょうまでの 30 日の分を読む。削除したもの・別のねこのものは数えない", async () => {
    // きょうの 0 時までの 30 日間と、その前後
    await insertPoops(["2026-11-23T00:00:00", "2026-12-22T23:59:59"], {
      hasBlood: true,
      color: "赤",
      consistency: "liquid",
    });
    await insertPoops(["2026-11-22T23:59:59", "2026-12-23T00:00:00"], {
      hasBlood: true,
    });
    await insertPoops(["2026-12-10T08:00:00"], {
      hasForeignObject: true,
      deletedAt: new Date(),
    });
    await insertPoops(["2026-12-10T08:00:00"], {
      catId: "memorial",
      hasForeignObject: true,
    });
    expect(await readTexts()).toEqual([
      "血が混じったうんちが、この30日で2回ありました。",
    ]);

    await insertPoops(
      ["2026-12-09T08:00:00", "2026-12-08T08:00:00", "2026-12-07T08:00:00"],
      { color: "茶色", hasForeignObject: true, consistency: "soft" },
    );
    expect(await readTexts()).toEqual([
      "血が混じったうんちが、この30日で2回ありました。",
      "いつもと違う色の記録が、2回ありました。",
      "「柔らかい」「液体」が、5回続きました。",
      "異物が混じったうんちが、この30日で3回ありました。",
    ]);
  });

  it("うんちの量と、回数・時刻の傾向を読む", async () => {
    const days = Array.from({ length: 7 }, (_, index) => 15 + index);
    await insertPoops(
      days.map((day) => `2026-12-${day}T08:00:00`),
      { amount: "少なめ" },
    );

    expect(await readTexts()).toEqual([
      "「少なめ」のうんちが、この7日で7回ありました。",
      "7日続けて、記録しています。",
      "1日平均1回です。",
      "朝8時ごろが多めです。",
    ]);
  });

  it("水の記録は、きのうまでの 4 週間の分を読む。削除したもの・別のねこのものは数えない", async () => {
    await insertWaters([
      // 3 週前の最初の日（11 月 24 日）より前は数えない
      ["2026-11-23", 9000],
      ...weekFrom("2026-11-24", 100),
      ...weekFrom("2026-12-01", 106),
      ...weekFrom("2026-12-08", 112),
      ...weekFrom("2026-12-15", 124),
      // 途中のきょう・先の日付
      ["2026-12-22", 9000],
      ["2026-12-23", 9000],
    ]);
    await insertWaters([["2026-12-20", 9000]], { deletedAt: new Date() });
    await insertWaters([["2026-12-20", 9000]], { catId: "memorial" });

    expect(await readTexts()).toEqual([
      "飲んだ量が、3週続けて増えています。",
      "30日続けて、記録しています。",
    ]);
    expect(await readColumns("waterIntakeTrend")).toEqual([
      "飲んだ量が、3週続けて増えています。",
      ["100ml", "106ml", "112ml", "124ml"],
    ]);

    // こぼれた記録があるきのうは、多く飲んだとは伝えない
    await insertWaters([["2026-12-21", 100]], { hasSpill: true });
    expect(await readTexts()).toHaveLength(2);
    await db.update(waterRecords).set({ hasSpill: false });
    expect(await readTexts()).toContain(
      "きのう飲んだ量は、いつもの1.5倍以上でした。",
    );
  });

  it("水の見た目の量・水替え・こぼれを読む", async () => {
    await insertWaters(
      weekFrom("2026-12-15", 100).map(([date]) => [date, null]),
      { subjectiveAmount: "less", wasWaterChanged: true },
    );
    expect(await readTexts()).toEqual([
      "「少ない」と感じた記録が、この7日で7回ありました。",
      "7日続けて、記録しています。",
      "この7日は、毎日水を替えています。",
    ]);

    await insertWaters(
      [
        ["2026-12-20", 100],
        ["2026-12-21", 100],
      ],
      { hasSpill: true },
    );
    expect(await readTexts()).toContain(
      "こぼれた記録が2回あり、飲んだ量が多めに出ています。",
    );
  });

  it("水の月ごとの量は、きのうまでの 1 年を、日ごとに足してから平均する", async () => {
    const daysOf = (month: string, intakeMl: number, firstDay = 1) =>
      weekFrom(`${month}-${String(firstDay).padStart(2, "0")}`, intakeMl).slice(
        0,
        5,
      );
    await insertWaters([
      // 1 年より前
      ...daysOf("2025-12", 9000),
      ...daysOf("2026-01", 90),
      // 1 日に 2 回記録した月
      ...daysOf("2026-08", 60),
      ...daysOf("2026-08", 64),
      ...daysOf("2026-09", 110),
      ...daysOf("2026-10", 100),
      ...daysOf("2026-11", 95),
      // きのうまでの 4 日と、途中のきょう
      ...daysOf("2026-12", 9000, 18),
    ]);
    await insertWaters([["2026-12-17", 9000]], { deletedAt: new Date() });
    await insertWaters(daysOf("2026-07", 9000), { catId: "memorial" });
    // 5 か月分しかない
    expect(await readColumns("waterTopMonth")).toBe(undefined);

    await insertWaters(daysOf("2026-07", 105));
    // 残量のない記録がある日は、その日のほかの記録も数えない
    await insertWaters([
      ["2026-07-20", 9000],
      ["2026-07-20", null],
    ]);
    expect(await readColumns("waterTopMonth")).toEqual([
      "この1年は、8月がいちばん多めでした。",
      [
        "90ml",
        ...Array(5).fill(null),
        "105ml",
        "124ml",
        "110ml",
        "100ml",
        "95ml",
        null,
      ],
    ]);
  });

  it("体重の記録は、期間を絞らずに読む。削除したもの・先の日付・別のねこのものは数えない", async () => {
    await insertWeights([
      ["2023-05-01", 3.9],
      ["2024-05-01", 4],
      ["2025-12-20", 4.1],
      ["2026-06-20", 4.15],
      ["2026-11-20", 4.3],
      ["2026-12-20", 4.55],
      // 先の日付
      ["2026-12-23", 9],
    ]);
    await insertWeights([["2024-06-01", 9]], { deletedAt: new Date() });
    await insertWeights([["2024-06-01", 9]], { catId: "memorial" });

    expect(await readTexts()).toEqual([
      "この1ヶ月で0.25kg増えました。",
      "この半年で0.40kg増えました。",
      "1年前より0.45kg増えました。",
      "4.55kgは、これまででいちばん重い記録です。",
    ]);
    expect(await readTexts("memorial")).toEqual([]);

    // 誕生日を足すと、子ねこのときからの増加は「気にしておきたいこと」に出さず、前回と比べて伝える
    await db
      .update(cats)
      .set({ birthDate: "2025-12-01" })
      .where(eq(cats.id, "cat-1"));
    expect(await readTexts()).toContain("前回より0.25kg増えました。");
  });

  it("BCS・体重の幅と、お迎えからの成長・測定の時期を読む", async () => {
    await insertWeights([
      ["2026-10-10", 4.12],
      ["2026-11-10", 4.15],
    ]);
    await insertWeights([["2026-12-01", 4.2]], { bcs: 3 });
    // 通知の設定がなければ、14 日で「体重測定のお願い」の期間がたつ
    expect(await readTexts()).toEqual([
      "前回より0.05kg増えました。",
      "前回の測定から、21日たちました。",
      "この3ヶ月は、4.1〜4.2kgのあいだです。",
    ]);

    await insertWeights([["2026-12-20", 4.18]], { bcs: 4 });
    await insertWeights([["2026-07-10", 1.4]]);
    await db
      .update(cats)
      .set({ birthDate: "2026-05-01", adoptedAt: "2026-07-01" })
      .where(eq(cats.id, "cat-1"));
    expect(await readTexts()).toEqual([
      "BCSが、3（理想体重）から4（やや肥満）になりました。",
      "前回より0.02kg減りました。",
      "この5ヶ月で2.78kg増えました。",
      "お迎えのときから、2.9倍の体重になりました。",
      "この3ヶ月は、4.1〜4.2kgのあいだです。",
    ]);
  });

  it("記録のないねこ・メモリーへ移したねこでは、空になる", async () => {
    await insertShampoos("memorial", DATES);

    expect(await readTexts()).toEqual([]);
    expect(await readTexts("memorial")).toEqual([]);
  });

  it("誕生日・お迎え・いっしょにいた日は、記録がなくても、プロフィールから求める", async () => {
    await insertShampoos("cat-1", DATES);
    await db
      .update(cats)
      .set({ birthDate: "2022-12-22", adoptedAt: "2024-01-14" })
      .where(eq(cats.id, "cat-1"));
    await db
      .update(cats)
      .set({ birthDate: "2020-12-22", adoptedAt: "2023-12-24" })
      .where(eq(cats.id, "memorial"));

    const BIRTHDAY_TEXT = "きょうは誕生日です。4歳になりました。";
    const ADOPTION_TEXT = "お迎えから、あと23日で3年です。";
    expect(await readTexts("cat-1", "(first: 2)")).toEqual([
      BIRTHDAY_TEXT,
      ADOPTION_TEXT,
    ]);
    // メモリーへ移した日は 2026-12-01
    expect(await readTexts("memorial")).toEqual([
      "いっしょにいた日は、1,073日です。",
    ]);

    await db
      .update(cats)
      .set({ birthDatePrecision: "month" })
      .where(eq(cats.id, "cat-1"));
    expect(await readTexts("cat-1", "(first: 1)")).toEqual([ADOPTION_TEXT]);
  });

  it("生後 100 日ごとの通知をオフにすると、その節目を出さない", async () => {
    await db
      .update(cats)
      .set({ birthDate: "2026-09-20" })
      .where(eq(cats.id, "cat-1"));
    expect(await readTexts()).toEqual(["あと7日で、生後100日です。"]);

    await db
      .insert(notificationSettings)
      .values({ catId: "cat-1", kind: "days_milestone", isEnabled: false });
    expect(await readTexts()).toEqual([]);
  });

  it("記録の続きは、種類を問わず、日付ごとに数える", async () => {
    // 1 日に 1 種類ずつ、12 種類で 12 日
    await insertFeedings("cat-1", [["2026-12-11", 100]]);
    await insertPoops(["2026-12-12T00:00:00"], {});
    await insertWeights([["2026-12-13", 4]]);
    await insertVomits(["2026-12-14T23:59:59"]);
    await insertWaters([["2026-12-15", 100]]);
    await insertShampoos("cat-1", ["2026-12-16"]);
    await insertBrushings(["2026-12-17"]);
    await insertCleaningTarget("トイレ", ["2026-12-18"], { isActive: false });
    await insertSymptom("くしゃみ", "2026-12-19", [
      ["2026-12-19T00:00:00Z", "ongoing"],
    ]);
    await insertMedication(["2026-12-20"], {}, { wasAdministered: false });
    await insertHospitalVisit("2026-12-21");
    await insertMemo("2026-12-22T23:59:59");
    // 数えないもの：削除した記録・削除した薬の記録・別のねこの記録・支出・日付を残さないメモ・先の日付
    await insertPoops(["2026-12-10T08:00:00"], { deletedAt: new Date() });
    await insertMedication(["2026-12-10"], { deletedAt: new Date() });
    await insertPoops(["2026-12-10T08:00:00"], { catId: "other" });
    await insertExpense("2026-12-10", 1000);
    await insertMemo(null, [], { createdAt: new Date("2026-12-10T03:00:00Z") });
    await insertPoops(["2026-12-23T00:00:00"], {});

    expect(await readTexts()).toContain("12日続けて、記録しています。");

    // きょうの記録がなくなると、きのうまでの 11 日
    await db.update(memoRecords).set({ deletedAt: new Date() });
    expect(await readTexts()).toContain("11日続けて、記録しています。");
  });

  it("記録の数は、区切りに達する記録を付けてから 7 日間伝える", async () => {
    const COUNT_TEXT = "たまの記録が、100件になりました。";
    await insertManyPoops(98, "2026-12-01T00:00:00Z");
    // 数えないもの：削除した記録・支出・日付を残さないメモ・先の日付
    await insertPoops(["2026-12-10T08:00:00"], { deletedAt: new Date() });
    await insertExpense("2026-12-10", 1000);
    await insertMemo(null);
    await insertPoops(["2026-12-23T00:00:00"], {});
    await insertShampoos("cat-1", ["2026-01-10"], {
      createdAt: new Date("2026-12-01T00:00:00Z"),
    });
    expect(await readTexts()).not.toContain(COUNT_TEXT);

    // 前の日付の記録でも、付けた日時（日本時間の 12 月 16 日 0 時）で決める
    await insertVomits(["2026-02-10T08:00:00"], {
      createdAt: new Date("2026-12-15T15:00:00Z"),
    });
    expect(await readTexts()).toContain(COUNT_TEXT);
    await db
      .update(vomitRecords)
      .set({ createdAt: new Date("2026-12-15T14:59:59Z") });
    expect(await readTexts()).not.toContain(COUNT_TEXT);
  });

  it("記録の数は、1,000 件より多くは数えない", async () => {
    const COUNT_TEXT = "たまの記録が、1,000件になりました。";
    await insertManyPoops(999, "2026-12-01T00:00:00Z");
    await insertManyPoops(50, "2026-12-20T00:00:00Z");
    expect(await readTexts()).toContain(COUNT_TEXT);

    await insertManyPoops(1, "2026-12-01T00:00:00Z");
    expect(await readTexts()).not.toContain(COUNT_TEXT);
  });

  it("家族の記録は、作成した人の履歴から、種類を問わずに数える", async () => {
    const familyTextOf = async () =>
      (await readTexts()).find((text) => text.includes("家族"));
    const textOf = (count: number) =>
      `この30日は、家族2人で${count}件の記録をつけました。`;

    // きょうまでの 30 日の始まりと終わり。12 種類を 1 件ずつ
    await insertFeedings("cat-1", [["2026-11-23", 100]]);
    await insertPoops(["2026-11-23T00:00:00"], {});
    await insertWeights([["2026-12-13", 4]]);
    await insertVomits(["2026-12-22T23:59:59"]);
    await insertWaters([["2026-12-15", 100]]);
    await insertShampoos("cat-1", ["2026-12-16"]);
    await insertBrushings(["2026-12-17"]);
    await insertCleaningTarget("トイレ", ["2026-12-18"]);
    await insertSymptom("くしゃみ", "2026-12-19", []);
    await insertMedication(["2026-12-20"]);
    await insertHospitalVisit("2026-12-21");
    await insertMemo("2026-12-22T10:00:00");
    await insertCreateLogs(user.id);
    expect(await familyTextOf()).toBe(undefined);

    // AI との接続・API から付けた記録も、操作したユーザーのものとして数える
    await insertPoops(["2026-12-10T08:00:00"], {});
    await insertCreateLogs(user.id, { mcpClientId: "client" });
    await insertPoops(["2026-12-11T08:00:00"], {});
    await insertCreateLogs(user.id, { apiTokenId: "token" });
    expect(await familyTextOf()).toBe(undefined);

    await insertPoops(["2026-12-12T08:00:00"], {});
    await insertCreateLogs("family");
    expect(await familyTextOf()).toBe(textOf(15));

    // 数えないもの：先の日付・30 日より前・削除した記録・別のねこの記録・支出・日付を残さないメモ・家のメンバーでない人の記録
    await insertPoops(["2026-11-22T23:59:59", "2026-12-23T00:00:00"], {});
    await insertPoops(["2026-12-10T08:00:00"], { deletedAt: new Date() });
    await insertPoops(["2026-12-10T08:00:00"], { catId: "memorial" });
    await insertExpense("2026-12-10", 1000);
    await insertMemo(null);
    await insertCreateLogs("family");
    await insertPoops(["2026-12-10T08:00:00"], {});
    await insertCreateLogs("user-2");
    // 編集しただけの人と、履歴を残し始める前の記録も数えない
    await db.insert(recordChangeLogs).values(
      (await db.select().from(vomitRecords)).map(({ id }) => ({
        recordType: "vomit_record" as const,
        recordId: id,
        action: "update" as const,
        userId: "family",
      })),
    );
    await insertPoops(["2026-12-10T08:00:00"], {});
    expect(await familyTextOf()).toBe(textOf(15));

    // 家から外れると、その人の記録を数えない
    await db
      .delete(householdMembers)
      .where(eq(householdMembers.userId, "family"));
    expect(await familyTextOf()).toBe(undefined);
  });

  it("嘔吐の記録は、きょうまでのすべてを読む。削除したもの・別のねこのものは数えない", async () => {
    await insertVomits(["2026-12-22T23:59:59"], { hasBlood: true });
    await insertVomits(["2026-12-10T21:00:00"], { hasForeignObject: true });
    await insertVomits(["2026-12-23T00:00:00"]);
    await insertVomits(["2025-01-10T05:00:00"], { deletedAt: new Date() });
    await insertVomits(["2025-01-10T05:00:00"], { catId: "memorial" });
    expect(await readTexts()).toEqual([
      "血が混じった嘔吐が、この30日で1回ありました。",
      "異物が混じった嘔吐が、この30日で1回ありました。",
    ]);

    // 1 年より前から記録しているため、前の 30 日と比べられる
    await insertVomits(["2025-01-10T05:00:00"]);
    expect(await readTexts()).toEqual([
      "前の30日より2回増えています。",
      "血が混じった嘔吐が、この30日で1回ありました。",
      "異物が混じった嘔吐が、この30日で1回ありました。",
    ]);
  });

  it("症状の記録は、きょうまでのすべてを読む。削除したもの・先の日付・別のねこのものは数えない", async () => {
    await insertSymptom("涙目", "2025-01-10", [
      ["2025-01-10T01:00:00Z", "ongoing"],
    ]);
    await insertSymptom("くしゃみ", "2026-12-22", [
      ["2026-12-21T22:00:00Z", "ongoing"],
    ]);
    await insertSymptom("下痢", "2026-12-23", [
      ["2026-12-21T22:00:00Z", "ongoing"],
    ]);
    for (const values of [{ deletedAt: new Date() }, { catId: "memorial" }]) {
      await insertSymptom(
        "食欲不振",
        "2026-12-10",
        [["2026-12-10T01:00:00Z", "ongoing"]],
        values,
      );
    }

    expect(await readTexts()).toEqual(["継続中の症状が2件あります。"]);
  });

  it("症状の状態の変化は、日本時間の日付で数える", async () => {
    await insertSymptom("下痢", "2026-12-04", [
      ["2026-12-04T01:00:00Z", "ongoing"],
      // 日本時間では 12 月 10 日の 0 時
      ["2026-12-09T15:00:00Z", "resolved"],
    ]);
    await insertSymptom("涙目", "2026-12-10", [
      ["2026-12-10T01:00:00Z", "ongoing"],
      // 日本時間では 12 月 16 日の 0 時。きょうまで 7 日
      ["2026-12-15T15:00:00Z", "improving"],
    ]);

    expect(await readTexts()).toEqual([
      "「涙目」が始まってから、12日たちました。いまは「改善」です。",
      "「下痢」は、6日で解消しました。",
    ]);
  });

  it("薬にひもづく症状と、その状態の変化を結びつける", async () => {
    const symptomId = await insertSymptom("涙目", "2026-12-10", [
      ["2026-12-10T01:00:00Z", "ongoing"],
      ["2026-12-18T01:00:00Z", "improving"],
    ]);
    await insertMedication([], { startDate: "2026-12-14", symptomId });
    await insertMedication([], { name: "整腸剤", startDate: "2026-12-16" });

    expect(await readTexts()).toEqual([
      "「涙目」が始まってから、12日たちました。いまは「改善」です。",
      "「目薬」を始めて5日目に、「涙目」が「改善」になりました。",
    ]);
  });

  it("投薬の記録は、きのうまでの 14 日ときょうの分を読む。削除したもの・別のねこのものは数えない", async () => {
    const days = (from: number, to: number) =>
      Array.from(
        { length: to - from + 1 },
        (_, index) => `2026-12-${String(from + index).padStart(2, "0")}`,
      );
    // 14 日前からの 9 日と、数えない 15 日前・先の日付
    const id = await insertMedication([
      "2026-12-07",
      ...days(8, 16),
      "2026-12-23",
    ]);
    await insertDoses(id, days(17, 20), { deletedAt: new Date() });
    await insertDoses(id, days(17, 19), { wasAdministered: false });
    // 削除した薬・別のねこの薬
    await insertMedication(days(8, 21), { deletedAt: new Date() });
    await insertMedication(days(8, 21), { catId: "memorial" });

    expect(await readTexts()).toEqual([
      "「飲ませられなかった」が、この7日で3回ありました。",
    ]);

    await insertDoses(id, ["2026-12-21"]);
    expect(await readTexts()).toEqual([
      "「飲ませられなかった」が、この7日で3回ありました。",
      "朝8時ごろにあげています。",
    ]);

    // 飲ませられなかったのが 1 回だけなら、あげられた回数を伝える
    const setAdministered = (dates: string[], wasAdministered: boolean) =>
      db
        .update(medicationDoses)
        .set({ wasAdministered })
        .where(
          inArray(
            medicationDoses.occurredAt,
            dates.map((date) => new Date(`${date}T08:00:00Z`)),
          ),
        );
    await setAdministered(days(17, 18), true);
    expect(await readTexts()).toEqual([
      "この7日は、6回のうち4回あげられました。",
      "朝8時ごろにあげています。",
    ]);
    await setAdministered(days(17, 18), false);

    // 服薬歴に移すと、服用中の薬のカードは出ない
    await db
      .update(medications)
      .set({ archivedAt: new Date("2026-12-22T08:00:00Z") })
      .where(eq(medications.id, id));
    expect(await readTexts()).toEqual([
      "「飲ませられなかった」が、この7日で3回ありました。",
    ]);
  });

  it("終わった薬は、始めた日から終了予定日までの、あげた記録を日ごとに数える", async () => {
    // 直近の記録を読む 14 日より前から、あげている
    const period = { startDate: "2026-11-27", endDate: "2026-12-15" };
    const days = Array.from({ length: 19 }, (_, index) =>
      new Date(Date.UTC(2026, 10, 27 + index)).toISOString().slice(0, 10),
    );
    const withoutLast = days.slice(0, -1);
    const id = await insertMedication(withoutLast, {
      ...period,
      name: "整腸剤",
    });
    // 終了予定日の分は、削除したもの・あげられなかったもの・日付が変わった後のものしかない
    await insertDoses(id, ["2026-12-15"], { deletedAt: new Date() });
    await insertDoses(id, ["2026-12-15"], { wasAdministered: false });
    await insertDoses(id, ["2026-12-16"], {
      occurredAt: new Date("2026-12-16T00:00:00Z"),
    });
    // 削除した薬・別のねこの薬
    await insertMedication(days, { ...period, deletedAt: new Date() });
    await insertMedication(days, { ...period, catId: "memorial" });
    // 終わって 8 日たった薬
    await insertMedication(withoutLast, { ...period, endDate: "2026-12-14" });
    expect(await readTexts()).toEqual([]);

    await insertDoses(id, ["2026-12-15"], {
      occurredAt: new Date("2026-12-15T23:59:59Z"),
    });
    expect(await readTexts()).toEqual([
      "「整腸剤」を19日間、最後まであげました。",
    ]);
  });

  it("通院の記録は、きょうまでのすべてを、症状の名前と病院代を添えて読む", async () => {
    await insertSymptom("下痢", "2026-10-01", [
      ["2026-10-01T03:00:00Z", "resolved"],
    ]);
    const [{ id: symptomId }] = await db.select().from(symptoms);
    await insertHospitalVisit("2026-04-18", { reason: "下痢" }, {});
    await insertHospitalVisit("2026-10-05", { symptomId }, {});
    // 削除した支出・削除した通院・先の日付・別のねこの通院
    await insertHospitalVisit("2026-12-22", {}, { deletedAt: new Date() });
    await insertHospitalVisit("2026-11-01", { deletedAt: new Date() }, {});
    await insertHospitalVisit("2026-12-23", {}, {});
    await insertHospitalVisit("2026-11-01", { catId: "memorial" }, {});

    const visitTexts = async () =>
      (await readTexts()).filter((text) => text.includes("通院"));
    expect(await visitTexts()).toEqual([
      "ことしは3回通院しました。",
      "「下痢」での通院は、この1年で2回目です。",
      "ことしの通院の費用は、10,000円です。",
    ]);

    // 削除した症状の名前は使わず、理由で数える
    await db.update(symptoms).set({ deletedAt: new Date() });
    expect(await visitTexts()).toContain(
      "「定期検診」での通院は、この1年で2回目です。",
    );
  });

  it("次回の予約とワクチンの接種を、通院の記録から読む", async () => {
    // 日本時間の 12 月 22 日 8 時に読む
    await insertHospitalVisit("2025-11-01", {
      reason: "ワクチン接種",
      nextVisitAt: new Date("2026-12-20T10:30:00Z"),
    });
    await insertHospitalVisit("2026-12-05", {
      nextVisitAt: new Date("2026-12-22T08:00:00Z"),
    });

    expect(await readTexts()).toEqual([
      "予約の日を2日過ぎましたが、通院の記録がありません。",
      "次の通院は、きょうの08:00です。",
      "ワクチン接種から、1年1ヶ月たちました。",
    ]);
  });

  it("支出は、関連するねこに含まれるものを、全額のまま読む。削除したもの・先の日付・別の家のものは数えない", async () => {
    await db.insert(cats).values({
      id: "cat-2",
      name: "みけ",
      sex: "female",
      householdId: "house-1",
    });
    await insertExpense("2026-10-31", 500, ["cat-1", "cat-2"]);
    await insertExpense("2026-11-22", 6200);
    // 2 匹で分け合った支出
    await insertExpense("2026-12-22", 3980, ["cat-1", "cat-2"]);
    await insertExpense("2026-12-23", 9000);
    await insertExpense("2026-12-10", 9000, ["cat-1"], {
      deletedAt: new Date(),
    });
    // ねこを選んでいない支出・別の家の支出
    await insertExpense("2026-12-10", 9000, []);
    await insertExpense("2026-12-10", 9000, ["cat-1"], {
      householdId: "house-2",
    });

    expect(await readTexts()).toEqual([
      "「ご飯」の支出が、先月より2,220円減りました。",
    ]);
    expect(await readTexts("cat-2")).toEqual([]);

    await insertExpense("2026-11-01", 1000, ["cat-2"]);
    expect(await readTexts("cat-2")).toEqual([
      "「ご飯」の支出が、先月より2,980円増えました。",
    ]);
  });

  it("支出は、1 年前の同じ月の、前の月から読む", async () => {
    await insertExpense("2025-10-31", 100);
    await insertExpense("2025-12-02", 2780);
    await insertExpense("2026-12-15", 3980);
    // 1 年前の月が、支出の記録を始めた月かどうかがわからない
    expect(await readTexts()).toEqual([]);

    await insertExpense("2025-11-01", 100);
    expect(await readTexts()).toEqual([
      "今月は、去年の12月より1,200円多めです。",
    ]);
  });

  it("支出の、分類の順位・月の平均・1 年の合計・ごはんを買う間隔を読む", async () => {
    await insertExpense("2026-07-01", 1000);
    await insertExpense("2026-08-10", 2000);
    await insertExpense("2026-09-10", 3000);
    await insertExpense("2026-10-10", 4000, ["cat-1"], { category: "toy" });
    await insertExpense("2026-11-10", 5000);

    expect(await readTexts()).toEqual([
      "前回ごはんを買ってから、42日たちました。",
      "この3ヶ月は、「ご飯」がいちばん多めです。",
      "月の支出は、平均4,000円です。",
    ]);

    await insertExpense("2026-06-10", 500);
    expect(await readColumns("expenseYearTotal")).toEqual([
      "ことしの合計は、15,500円です。",
      [
        ...Array(5).fill(null),
        "500円",
        "1,000円",
        "2,000円",
        "3,000円",
        "4,000円",
        "5,000円",
        "0円",
      ],
    ]);
  });

  it("ブラッシングの記録は、きょうの月までの 12 か月の分を読む。削除したもの・別のねこのものは数えない", async () => {
    // 12 か月前の月のはじめから、およそ 60 日ごと
    await insertBrushings([
      "2026-01-01",
      "2026-03-01",
      "2026-05-01",
      "2026-07-01",
    ]);
    await insertBrushings(["2026-08-30"], { hasSkinIssue: true });
    // 12 か月より前・先の日付・削除したもの・別のねこのもの
    await insertBrushings(["2025-12-31", "2026-12-23"]);
    await insertBrushings(["2026-12-20"], {
      hasSkinIssue: true,
      deletedAt: new Date(),
    });
    await insertBrushings(["2026-12-20"], {
      catId: "memorial",
      hasSkinIssue: true,
    });

    expect(await readTexts()).toEqual([
      "前回から114日。いつもの間隔より54日長めです。",
    ]);

    await insertBrushings(["2026-12-18", "2026-12-19"], {
      hasMats: true,
      shedAmount: "more",
    });
    await insertBrushings(["2026-12-20"], {
      hasSkinIssue: true,
      shedAmount: "more",
    });
    expect(await readTexts()).toEqual([
      "皮ふに気になるところが、この30日で1回ありました。",
      "毛玉が、この30日で2回ありました。",
      "抜け毛が「多い」日が、続いています。",
      "この7日で3回ブラッシングしました。",
    ]);
  });

  it("ブラッシングの、続いている週・抜け毛の多い月・1 回の長さを読む", async () => {
    await insertBrushings(
      ["2026-07-10", "2026-08-10", "2026-09-10", "2026-10-10"],
      { shedAmount: "usual" },
    );
    await insertBrushings(["2026-11-09", "2026-11-10", "2026-11-11"], {
      shedAmount: "more",
    });
    await insertBrushings(["2026-12-06", "2026-12-13", "2026-12-20"], {
      shedAmount: "less",
      durationMinutes: 12,
    });

    expect(await readTexts()).toEqual([
      "この7日で1回ブラッシングしました。",
      "3週続けて、週に1回以上できています。",
      "抜け毛は、11月に多めです。",
      "1回の長さは、平均12分です。",
    ]);
  });

  it("掃除の予定日は、掃除の画面と同じになる。無効な対象・別のねこの対象・削除した記録は使わない", async () => {
    await insertCleaningTarget("給水器", ["2026-12-05", "2026-12-12"]);
    await insertCleanings("給水器", ["2026-12-20"], { deletedAt: new Date() });
    await insertCleaningTarget("猫砂", ["2026-11-23"], {
      frequencyValue: 1,
      frequencyUnit: "months",
    });
    await insertCleaningTarget("無効な対象", ["2026-12-01"], {
      isActive: false,
    });
    await insertCleaningTarget("別のねこの対象", ["2026-12-01"], {
      catId: "memorial",
    });
    const read = async () => {
      const { data, errors } = await executeGraphql(
        user,
        `{ cat(id: "cat-1") {
          highlights {
            text
            chart { ... on HighlightListChart { items { label valueText } } }
          }
          cleaningTargets { name nextDueDate isActive }
        } }`,
      );
      expect(errors).toBe(undefined);
      return data.cat;
    };

    expect(await read()).toEqual({
      highlights: [
        {
          text: "「給水器」の掃除が、予定日を3日過ぎています。",
          chart: {
            items: [
              { label: "給水器", valueText: "3日前" },
              { label: "猫砂", valueText: "あと1日" },
            ],
          },
        },
        {
          text: "「猫砂」は、あしたが掃除の予定日です。",
          chart: { items: [{ label: "猫砂", valueText: "あした" }] },
        },
      ],
      cleaningTargets: expect.arrayContaining([
        { name: "給水器", nextDueDate: "2026-12-19", isActive: true },
        { name: "猫砂", nextDueDate: "2026-12-23", isActive: true },
      ]),
    });

    // 先の日付の記録も、掃除の画面では前回の実施日になる
    await insertCleanings("給水器", ["2026-12-24"]);
    expect(await read()).toEqual({
      highlights: [
        {
          text: "「猫砂」は、あしたが掃除の予定日です。",
          chart: {
            items: [
              { label: "猫砂", valueText: "あした" },
              { label: "給水器", valueText: "12月31日" },
            ],
          },
        },
      ],
      cleaningTargets: expect.arrayContaining([
        { name: "給水器", nextDueDate: "2026-12-31", isActive: true },
      ]),
    });
  });

  it("掃除の間隔は、30 日より前の記録も読んで求める。削除したもの・先の日付のものは数えない", async () => {
    // 100 日ごと。前回の予定日を 5 日過ぎている
    await insertCleaningTarget(
      "給水器",
      ["2025-08-14", "2025-11-22", "2026-03-02", "2026-06-10", "2026-09-18"],
      { frequencyValue: 90 },
    );
    await insertCleanings("給水器", ["2026-08-01"], { deletedAt: new Date() });
    expect(await readTexts()).toEqual([
      "「給水器」の掃除が、予定日を5日過ぎています。",
      "「給水器」は、設定より10日長めの間隔です。",
    ]);

    // 9 週間、毎日。30 日より前の記録がたくさんあっても、30 日の分はすべて読む
    await insertCleaningTarget("おしっこシート", [], { frequencyValue: 1 });
    for (const from of [
      "2026-10-21",
      "2026-10-28",
      "2026-11-04",
      "2026-11-11",
      "2026-11-18",
      "2026-11-25",
      "2026-12-02",
      "2026-12-09",
      "2026-12-16",
    ]) {
      await insertCleanings(
        "おしっこシート",
        weekFrom(from, 1).map(([date]) => date),
      );
    }
    await insertCleanings("おしっこシート", ["2026-12-23"]);
    expect(await readTexts()).toContain(
      "この30日は、30回すべて予定日までにできました。",
    );
  });

  it("掃除の通知のオン・オフは、掃除対象ごとに見る", async () => {
    await insertCleaningTarget("給水器", ["2026-12-05"]);
    await insertCleaningTarget("猫砂", ["2026-12-12"]);
    const setEnabled = (referenceId: string, isEnabled: boolean) =>
      db.insert(notificationSettings).values({
        catId: "cat-1",
        kind: "cleaning_due",
        referenceId,
        isEnabled,
      });

    await setEnabled("猫砂", true);
    expect(await readTexts()).toEqual([
      "「給水器」の掃除が、予定日を10日過ぎています。",
    ]);

    await setEnabled("給水器", false);
    expect(await readTexts()).toEqual([
      "「猫砂」の掃除が、予定日を3日過ぎています。",
    ]);
  });

  it("掃除対象を追加した日は、日本時間で数える", async () => {
    await insertCleaningTarget("おしっこシート", [], {
      // 日本時間の 12 月 15 日 0 時
      createdAt: new Date("2026-12-14T15:00:00Z"),
    });
    await insertCleaningTarget("猫砂", [], {
      // 日本時間の 12 月 16 日 0 時
      createdAt: new Date("2026-12-15T15:00:00Z"),
    });

    expect(await readTexts()).toEqual([
      "「おしっこシート」は、まだ掃除の記録がありません。",
    ]);
  });

  it("メモは、日付を残さないものを作成した日時（日本時間）で数える。削除したもの・先の日付・別のねこのものは数えない", async () => {
    await insertMemo("2026-11-23T00:00:00");
    await insertMemo("2026-12-22T23:59:00");
    // 日本時間の 11 月 23 日 0 時に作成
    await insertMemo(null, [], { createdAt: new Date("2026-11-22T15:00:00Z") });
    expect(await readTexts()).toEqual(["この30日で、3件のメモを残しました。"]);

    await insertMemo(null, [], { createdAt: new Date("2026-11-22T14:59:59Z") });
    await insertMemo("2026-11-22T23:59:00");
    await insertMemo("2026-12-23T00:00:00");
    await insertMemo("2026-12-01T00:00:00", [], { deletedAt: new Date() });
    await insertMemo("2026-12-01T00:00:00", [], { catId: "other" });
    expect(await readTexts()).toEqual(["この30日で、3件のメモを残しました。"]);
  });

  it("1 年前・2 年前のきょうのメモと、はじめてのメモを、ラベルを作った順に添えて引用する", async () => {
    await insertMemo("2024-12-17T10:00:00", ["日常", "病院"], {
      content: "うちに来た日",
    });
    await insertMemo("2025-12-21T23:59:00", ["病院", "日常"], {
      content: "こたつから出てこない",
    });
    await insertMemo("2025-12-24T00:00:00");
    // 日付を残さないメモは、「1 年前のきょう」に使わない
    await insertMemo(null, [], { createdAt: new Date("2025-12-22T03:00:00Z") });

    expect(await readMemoCards()).toEqual([
      [
        "1年前のいまごろのメモがあります。",
        "こたつから出てこない",
        "2025年12月21日・日常・病院",
      ],
      [
        "はじめてのメモから、2年がたちました。",
        "うちに来た日",
        "2024年12月17日・日常・病院",
      ],
    ]);

    await insertMemo("2024-12-23T23:59:00");
    await insertMemo("2024-12-10T00:00:00", [], { deletedAt: new Date() });
    await db
      .update(memoRecords)
      .set({ deletedAt: new Date() })
      .where(eq(memoRecords.content, "こたつから出てこない"));
    expect(await readMemoCards()).toEqual([
      [
        "2年前のいまごろのメモがあります。",
        "2024-12-23T23:59:00のメモ",
        "2024年12月23日",
      ],
      [
        "はじめてのメモから、2年がたちました。",
        "うちに来た日",
        "2024年12月17日・日常・病院",
      ],
    ]);
  });

  it("日付を残さないメモがいちばん古ければ、作成した日から数える", async () => {
    // 日本時間の 2025 年 12 月 22 日 0 時に作成
    await insertMemo(null, [], {
      createdAt: new Date("2025-12-21T15:00:00Z"),
      content: "好きなおもちゃはねずみ",
    });
    await insertMemo("2026-01-10T00:00:00");

    expect(await readMemoCards()).toEqual([
      [
        "はじめてのメモから、1年がたちました。",
        "好きなおもちゃはねずみ",
        "2025年12月22日に作成",
      ],
    ]);
  });

  it("メモリーへ移したねこにも、1 年前のきょうのメモを出す", async () => {
    await insertMemo("2025-12-22T10:00:00", ["日常"], { catId: "memorial" });

    expect(await readTexts("memorial")).toEqual([
      "1年前のきょうのメモがあります。",
    ]);
  });

  it("ラベルの付いたメモを、ねこごとに数える。削除したもの・先の日付のものは数えない", async () => {
    await db.insert(cats).values({
      id: "cat-2",
      name: "みけ",
      sex: "female",
      householdId: "house-1",
    });
    const readRanking = async () => {
      const { data, errors } = await executeGraphql(
        user,
        `{ cat(id: "cat-1") { highlights {
          text
          chart { ... on HighlightRankingChart { items { label valueText } } }
        } } }`,
      );
      expect(errors).toBe(undefined);
      const highlight = data.cat.highlights.find(
        ({ chart }: { chart: { items?: unknown } }) => chart?.items,
      );
      return (
        highlight && [
          highlight.text,
          ...highlight.chart.items.map(
            (item: { label: string; valueText: string }) =>
              `${item.label} ${item.valueText}`,
          ),
        ]
      );
    };
    // この 7 日より前に 9 件
    for (let day = 1; day <= 8; day++) {
      await insertMemo(`2026-10-0${day}T10:00:00`, ["日常"]);
    }
    await insertMemo("2026-12-15T23:59:00", ["日常", "病院"]);
    await insertMemo("2026-12-16T00:00:00", ["日常"], {
      deletedAt: new Date(),
    });
    await insertMemo("2026-12-23T00:00:00", ["日常"]);
    await insertMemo("2026-12-20T00:00:00", ["日常"], { catId: "cat-2" });
    expect(await readRanking()).toBe(undefined);

    // 日本時間の 12 月 16 日 0 時に作成
    await insertMemo(null, ["日常"], {
      createdAt: new Date("2026-12-15T15:00:00Z"),
    });
    expect(await readRanking()).toEqual([
      "「日常」のメモが、10件になりました。",
      "日常 10件",
      "病院 1件",
    ]);
    expect(await readTexts("cat-2")).toEqual([]);

    // 区切りになった日から 7 日たつと、出さない
    vi.setSystemTime(new Date("2026-12-22T15:00:00Z"));
    expect(await readRanking()).toBe(undefined);
  });

  it("求められないカードがあっても、ほかのカードは返し、エラーをログに残す", async () => {
    await insertShampoos("cat-1", DATES);
    const error = new Error("不具合");
    const consoleError = vi.spyOn(console, "error").mockReturnValue();
    const { evaluate } = SHAMPOO_HIGHLIGHTS;
    const evaluateMock = vi
      .spyOn(SHAMPOO_HIGHLIGHTS, "evaluate")
      .mockImplementation((sources, context, onError) => {
        onError(error, ["broken"]);
        return evaluate(sources, context, onError);
      });

    expect(await readTexts()).toEqual([YEAR_COUNT_TEXT, USUAL_INTERVAL_TEXT]);
    expect(consoleError).toHaveBeenCalledWith(
      "ハイライトの一部を求められませんでした",
      { catId: "cat-1", kinds: ["broken"] },
      error,
    );
    evaluateMock.mockRestore();
    consoleError.mockRestore();
  });

  it("別の家のねこのハイライトは読めない", async () => {
    await insertShampoos("other", DATES);
    const READ = `query ($id: ID!) { cat(id: $id) { highlights { text } } }`;

    const result = await executeGraphql(user, READ, { id: "other" });

    expect(errorCodeOf(result)).toBe("NOT_FOUND");
    expect(result).toEqual(await executeGraphql(user, READ, { id: "missing" }));
    const { data } = await executeGraphql(
      user,
      "{ cats { id highlights { text } } }",
    );
    expect(data.cats).toHaveLength(2);
    expect(data.cats).toEqual(
      expect.arrayContaining([
        { id: "cat-1", highlights: [] },
        { id: "memorial", highlights: [] },
      ]),
    );
  });

  it("1 回の往復でまとめて読み、ねこが増えても D1 の読み取りは増えない", async () => {
    const batch = vi.spyOn(db, "batch");
    const readAll = async () => {
      queries.length = 0;
      batch.mockClear();
      const { data, errors } = await executeGraphql(
        user,
        `{ cats {
          id
          first: highlights(first: 1) { text }
          highlights { text }
        } }`,
      );
      expect(errors).toBe(undefined);
      expect(batch).toHaveBeenCalledTimes(1);
      return { cats: data.cats, queryCount: queries.length };
    };
    await insertShampoos("cat-1", DATES);
    const before = await readAll();

    const added = ["added-1", "added-2"];
    await db.insert(cats).values(
      added.map((id) => ({
        id,
        name: id,
        sex: "female" as const,
        householdId: "house-1",
      })),
    );
    await insertShampoos("added-1", DATES.slice(1));
    const after = await readAll();

    expect(after.queryCount).toBe(before.queryCount);
    const byId = new Map(
      after.cats.map((cat: { id: string }) => [cat.id, cat]),
    );
    expect(byId.get("cat-1")).toMatchObject({
      first: [{ text: YEAR_COUNT_TEXT }],
      highlights: [{ text: YEAR_COUNT_TEXT }, { text: USUAL_INTERVAL_TEXT }],
    });
    expect(byId.get("added-1")).toMatchObject({
      highlights: [{ text: "ことしは2回シャンプーしました。" }],
    });
    expect(byId.get("added-2")).toMatchObject({ highlights: [] });
  });
});
