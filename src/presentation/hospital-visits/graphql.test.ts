// @vitest-environment node
import { eq, isNull } from "drizzle-orm";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createHospitalVisit } from "@/application/hospital-visits/mutations";
import {
  expenseRecordHospitalVisits,
  expenseRecords,
  hospitalVisits,
  medications,
  recordChangeLogs,
  symptoms,
  type User,
} from "@/db/schema";
import { createTestDb, TEST_D1, type TestDb } from "@/db/testing/testDb";
import { hospitalVisitFormSchema } from "@/domain/hospital-visits/schema";
import { testCatRecordGraphql } from "@/features/graphql/testing/catRecord";
import { executeGraphql } from "@/features/graphql/testing/executeGraphql";
import { insertHouseholds } from "@/features/graphql/testing/fixtures";
import { userActor } from "@/features/shared/recordActor";

vi.mock("@/db/client", () => import("@/db/testing/testDb"));

let db: TestDb;
let queries: string[];
let user: User;

beforeEach(async () => {
  ({ db, queries } = await createTestDb());
  ({ user } = await insertHouseholds(db));
  await db.insert(symptoms).values(
    ["cat-1", "memorial", "other"].map((catId) => ({
      id: `symptom-${catId}`,
      catId,
      onsetAt: new Date("2026-11-01T10:00:00Z"),
      symptomType: "せき",
      status: "ongoing" as const,
    })),
  );
});

const INPUT = {
  visitedDate: "2026-12-24",
  visitedTime: "10:30",
  reason: "  せきが続く  ",
  symptomId: "symptom-cat-1",
  diagnosis: "気管支炎",
  examinationResults: "レントゲンは異常なし",
  treatment: "吸入",
  expenseAmountYen: 5400,
  nextVisitDate: "2027-01-07",
  nextVisitTime: "11:00",
  memo: "食欲はある",
};

const FIELDS = `
  id visitedDate visitedTime reason symptomId diagnosis examinationResults
  treatment nextVisitDate nextVisitTime memo
`;
const create = (input: Record<string, unknown>) =>
  executeGraphql(
    user,
    `mutation ($input: CreateHospitalVisitInput!) {
      createHospitalVisit(catId: "cat-1", input: $input) { record { ${FIELDS} } }
    }`,
    { input },
  );
const update = (id: string, input: Record<string, unknown>) =>
  executeGraphql(
    user,
    `mutation ($id: ID!, $input: UpdateHospitalVisitInput!) {
      updateHospitalVisit(catId: "cat-1", id: $id, input: $input) { record { ${FIELDS} } }
    }`,
    { id, input },
  );

testCatRecordGraphql({
  name: "HospitalVisit",
  table: hospitalVisits,
  values: (visitedAt) => ({ visitedAt, reason: "健康診断" }),
  // 病院代の支出の履歴は、下のテストで確かめる
  createInput: { ...INPUT, symptomId: null, expenseAmountYen: null },
  updateInput: { memo: "x" },
  hasMedia: true,
});

const contentOf = async (id: string) => {
  const [{ id: _id, createdAt: _c, updatedAt: _u, ...content }] = await db
    .select()
    .from(hospitalVisits)
    .where(eq(hospitalVisits.id, id));
  return content;
};

/** 通院の記録に紐付いている、削除されていない支出の記録 */
const expensesOf = (visitId: string) =>
  db
    .select({
      id: expenseRecords.id,
      householdId: expenseRecords.householdId,
      spentAt: expenseRecords.spentAt,
      amountYen: expenseRecords.amountYen,
      category: expenseRecords.category,
    })
    .from(expenseRecords)
    .innerJoin(
      expenseRecordHospitalVisits,
      eq(expenseRecordHospitalVisits.expenseRecordId, expenseRecords.id),
    )
    .where(eq(expenseRecordHospitalVisits.hospitalVisitId, visitId));

describe("通院の記録の書き込み", () => {
  it("追加すると、画面のフォームから保存したときと同じ値になり、病院代の支出も作る", async () => {
    const { data, errors } = await create(INPUT);

    expect(errors).toBe(undefined);
    const { record } = data.createHospitalVisit;
    const { expenseAmountYen, ...content } = INPUT;
    expect(record).toEqual({
      ...content,
      id: expect.any(String),
      reason: "せきが続く",
    });

    const byForm = await createHospitalVisit(
      { id: "cat-1", householdId: "house-1" },
      hospitalVisitFormSchema.parse(INPUT),
      userActor(user),
      TEST_D1,
    );
    const formId = "id" in byForm ? byForm.id : "";
    expect(await contentOf(record.id)).toEqual(await contentOf(formId));
    const [expense] = await expensesOf(record.id);
    expect(expense).toMatchObject({ amountYen: expenseAmountYen });
    expect({ ...(await expensesOf(formId))[0], id: expense.id }).toEqual(
      expense,
    );
  });

  it("通院と、病院代の支出の両方に、操作した人の履歴を残す", async () => {
    await create(INPUT);

    const logs = await db.select().from(recordChangeLogs);
    expect(logs).toHaveLength(2);
    expect(logs).toMatchObject(
      ["hospital_visit", "expense"].map((recordType) => ({
        recordType,
        action: "create",
        userId: "user-1",
      })),
    );
  });

  it("編集では、指定した項目だけを変え、病院代の支出を残す", async () => {
    const { record } = (await create(INPUT)).data.createHospitalVisit;
    const [expense] = await expensesOf(record.id);

    const { data } = await update(record.id, {
      visitedDate: "2026-12-23",
      symptomId: null,
      nextVisitDate: null,
      nextVisitTime: null,
    });

    expect(data.updateHospitalVisit.record).toEqual({
      ...record,
      visitedDate: "2026-12-23",
      symptomId: null,
      nextVisitDate: null,
      nextVisitTime: null,
    });
    // 支出日は、受診日に合わせて変わる
    expect(await expensesOf(record.id)).toEqual([
      { ...expense, spentAt: new Date("2026-12-23T00:00:00Z") },
    ]);
  });

  it("編集で病院代を変えると支出の金額も変わり、null にすると支出を削除する", async () => {
    const { record } = (await create(INPUT)).data.createHospitalVisit;

    await update(record.id, { expenseAmountYen: 3000 });
    expect(await expensesOf(record.id)).toMatchObject([{ amountYen: 3000 }]);

    await update(record.id, { expenseAmountYen: null });
    expect(
      await db
        .select()
        .from(expenseRecords)
        .where(isNull(expenseRecords.deletedAt)),
    ).toEqual([]);
  });

  it("病院代を指定せずに、同じ日の病院の支出と紐付けられる", async () => {
    await db.insert(expenseRecords).values(
      [
        { id: "same-day", householdId: "house-1", spentAt: "2026-12-24" },
        { id: "other-day", householdId: "house-1", spentAt: "2026-12-23" },
        { id: "other-house", householdId: "house-2", spentAt: "2026-12-24" },
      ].map(({ spentAt, ...expense }) => ({
        ...expense,
        spentAt: new Date(`${spentAt}T00:00:00Z`),
        amountYen: 8000,
        category: "hospital" as const,
      })),
    );
    const { expenseAmountYen: _, ...input } = INPUT;

    const linked = await create({ ...input, linkExpenseRecordId: "same-day" });
    const { record } = linked.data.createHospitalVisit;
    expect(await expensesOf(record.id)).toMatchObject([
      { id: "same-day", amountYen: 8000 },
    ]);
    // 病院代に触れない編集では、紐付けも金額も変わらない
    await update(record.id, { memo: null });
    expect(await expensesOf(record.id)).toMatchObject([
      { id: "same-day", amountYen: 8000 },
    ]);

    for (const linkExpenseRecordId of ["other-day", "other-house", "none"]) {
      const { errors } = await create({ ...input, linkExpenseRecordId });
      expect(errors?.[0].extensions).toEqual({
        code: "BAD_USER_INPUT",
        fieldErrors: {
          linkExpenseRecordId: [
            "紐付ける支出記録が見つかりませんでした。もう一度保存してください",
          ],
        },
      });
    }
    expect(await db.select().from(hospitalVisits)).toHaveLength(1);
  });

  it("別の猫の症状の記録とは紐付けず、入力の項目のエラーにする", async () => {
    const { record } = (await create(INPUT)).data.createHospitalVisit;

    for (const symptomId of ["symptom-other", "symptom-memorial", "none"]) {
      const results = [
        await create({ ...INPUT, symptomId }),
        await update(record.id, { symptomId }),
      ];
      for (const { errors } of results) {
        expect(errors?.[0].extensions).toEqual({
          code: "BAD_USER_INPUT",
          fieldErrors: { symptomId: ["関連する症状が見つかりませんでした"] },
        });
      }
    }
    expect(await db.select().from(hospitalVisits)).toHaveLength(1);
    expect(await db.select().from(expenseRecords)).toHaveLength(1);
  });

  it("入力のエラーは、画面と同じ文言を項目ごとに返す", async () => {
    const invalid = await create({
      ...INPUT,
      reason: " ",
      expenseAmountYen: -1,
    });
    const halfNextVisit = await create({ ...INPUT, nextVisitTime: null });

    expect(invalid.errors?.[0].extensions).toEqual({
      code: "BAD_USER_INPUT",
      fieldErrors: {
        reason: ["受診理由を入力してください"],
        expenseAmountYen: [expect.stringContaining("金額")],
      },
    });
    expect(halfNextVisit.errors?.[0].extensions).toEqual({
      code: "BAD_USER_INPUT",
      fieldErrors: {
        nextVisitTime: [
          "次回受診予定日と時刻はどちらも入力するか、どちらも空にしてください",
        ],
      },
    });
  });
});

describe("通院の記録の読み取り", () => {
  const visit = (id: string, visitedAt: string, catId = "cat-1") => ({
    id,
    catId,
    visitedAt: new Date(visitedAt),
    reason: "せき",
    symptomId: `symptom-${catId}`,
  });
  const medication = (
    id: string,
    hospitalVisitId: string,
    catId = "cat-1",
  ) => ({
    id,
    catId,
    hospitalVisitId,
    name: id,
    doseAmount: "1錠",
    dosesPerDay: 1,
    startDate: "2026-12-24",
  });

  it("症状・処方された薬とのつながりを、両方の向きから読む。記録が増えても D1 への往復は増えない", async () => {
    await db
      .insert(hospitalVisits)
      .values([visit("v1", "2026-12-01T10:00:00Z")]);
    await db.insert(medications).values([medication("m1", "v1")]);
    await db
      .update(symptoms)
      .set({ hospitalVisitId: "v1" })
      .where(eq(symptoms.id, "symptom-cat-1"));
    const read = () =>
      executeGraphql(
        user,
        `{ cats { id
          hospitalVisits { edges { node {
            id symptom { id hospitalVisit { id } } medications { id hospitalVisit { id } }
          } } }
        } }`,
      );

    queries.length = 0;
    const { data, errors } = await read();
    const queryCount = queries.length;

    expect(errors).toBe(undefined);
    const visitsOf = (
      result: typeof data,
      catId: string,
    ): { id: string; medications: { id: string }[] }[] =>
      result.cats
        .find(({ id }: { id: string }) => id === catId)
        .hospitalVisits.edges.map(({ node }: { node: unknown }) => node);
    expect(visitsOf(data, "cat-1")).toEqual([
      {
        id: "v1",
        symptom: { id: "symptom-cat-1", hospitalVisit: { id: "v1" } },
        medications: [{ id: "m1", hospitalVisit: { id: "v1" } }],
      },
    ]);

    await db
      .insert(hospitalVisits)
      .values([
        visit("v2", "2026-12-02T10:00:00Z"),
        visit("v3", "2026-12-03T10:00:00Z", "memorial"),
      ]);
    await db.insert(medications).values([
      medication("m2", "v2"),
      medication("m3", "v3", "memorial"),
      // 猫の違う薬は、紐付いていても返さない
      medication("wrong", "v3", "other"),
    ]);
    queries.length = 0;
    const more = await read();

    expect(queries).toHaveLength(queryCount);
    expect(
      visitsOf(more.data, "cat-1").map(({ medications }) => medications[0].id),
    ).toEqual(["m2", "m1"]);
    expect(visitsOf(more.data, "memorial")[0].medications).toMatchObject([
      { id: "m3" },
    ]);
  });

  it("避妊・去勢手術の通院かを返す", async () => {
    const { data } = await executeGraphql(
      user,
      `mutation ($input: CreateHospitalVisitInput!) {
        createHospitalVisit(catId: "cat-1", input: $input) { record { isNeuterVisit } }
      }`,
      { input: { ...INPUT, reason: "去勢手術の相談" } },
    );

    expect(data.createHospitalVisit.record).toEqual({ isNeuterVisit: true });
  });

  it("カレンダーは、期間内の通院した日と回数を古い順に返す", async () => {
    await db
      .insert(hospitalVisits)
      .values([
        visit("late", "2026-12-24T23:59:00Z"),
        visit("early", "2026-12-24T00:00:00Z"),
        visit("first", "2026-12-01T00:00:00Z"),
        visit("before", "2026-11-30T23:59:00Z"),
        visit("after", "2026-12-25T00:00:00Z"),
        { ...visit("deleted", "2026-12-02T00:00:00Z"), deletedAt: new Date() },
        visit("memorial", "2026-12-03T00:00:00Z", "memorial"),
      ]);

    const { data } = await executeGraphql(
      user,
      `{ cat(id: "cat-1") {
        hospitalVisitCalendar(from: "2026-12-01", to: "2026-12-24") { date count }
      } }`,
    );

    expect(data.cat.hospitalVisitCalendar).toEqual([
      { date: "2026-12-01", count: 1 },
      { date: "2026-12-24", count: 2 },
    ]);
  });
});
