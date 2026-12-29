// @vitest-environment node
import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createExpense } from "@/application/expenses/mutations";
import {
  cats,
  expenseRecordCats,
  expenseRecordHospitalVisits,
  expenseRecords,
  hospitalVisits,
  mediaAssets,
  recordChangeLogs,
  type User,
} from "@/db/schema";
import { createTestDb, TEST_D1, type TestDb } from "@/db/testing/testDb";
import { expenseFormSchema } from "@/domain/expenses/schema";
import {
  errorCodeOf,
  executeGraphql,
} from "@/features/graphql/testing/executeGraphql";
import { insertHouseholds } from "@/features/graphql/testing/fixtures";
import { createFakeBucket } from "@/features/media/testing/fakeBucket";
import { userActor } from "@/features/shared/recordActor";
import {
  getExpenseRecordForUser,
  listCatIdsByExpenseRecords,
} from "@/infrastructure/expenses/queries";

vi.mock("@/db/client", () => import("@/db/testing/testDb"));

let db: TestDb;
let queries: string[];
let user: User;

beforeEach(async () => {
  ({ db, queries } = await createTestDb());
  ({ user } = await insertHouseholds(db));
  await db.insert(cats).values({
    id: "cat-2",
    name: "みけ",
    sex: "female",
    householdId: "house-1",
    createdAt: new Date("2027-01-01T00:00:00Z"),
  });
  await db
    .insert(hospitalVisits)
    .values([
      visit("v1", "cat-1", "2026-12-24T10:00:00Z"),
      visit("v2", "cat-2", "2026-12-24T09:00:00Z"),
      visit("v-other-day", "cat-1", "2026-12-23T23:59:00Z"),
      visit("v-other-house", "other", "2026-12-24T10:00:00Z"),
    ]);
});

const visit = (id: string, catId: string, visitedAt: string) => ({
  id,
  catId,
  visitedAt: new Date(visitedAt),
  reason: id,
});

type ExpenseRow = Partial<typeof expenseRecords.$inferInsert> & {
  id: string;
  date: string;
  catIds?: string[];
};
async function insertExpense({ date, catIds = [], ...row }: ExpenseRow) {
  await db.insert(expenseRecords).values({
    householdId: "house-1",
    spentAt: new Date(`${date}T00:00:00Z`),
    amountYen: 1000,
    category: "food",
    ...row,
  });
  for (const catId of catIds) {
    await db.insert(expenseRecordCats).values({
      expenseRecordId: row.id,
      catId,
    });
  }
}

const INPUT = {
  spentDate: "2026-12-24",
  amountYen: 5400,
  category: "HOSPITAL",
  catIds: ["cat-2"],
  hospitalVisitIds: ["v1"],
  memo: "  2匹分  ",
};
const FIELDS = `
  id spentDate amountYen category memo cats { id } hospitalVisits { id }
  household { id }
`;
const create = (input: Record<string, unknown>, by = user) =>
  executeGraphql(
    by,
    `mutation ($input: CreateExpenseInput!) {
      createExpense(input: $input) { record { ${FIELDS} } }
    }`,
    { input: { householdId: "house-1", ...input } },
  );
const update = (id: string, input: Record<string, unknown>, by = user) =>
  executeGraphql(
    by,
    `mutation ($id: ID!, $input: UpdateExpenseInput!) {
      updateExpense(id: $id, input: $input) { record { ${FIELDS} } }
    }`,
    { id, input },
  );
const ids = (items: { id: string }[]) => items.map(({ id }) => id);

describe("支出の記録の書き込み", () => {
  it("追加すると、画面のフォームから保存したときと同じ値になり、通院したねこも関連付ける", async () => {
    const { data, errors } = await create(INPUT);

    expect(errors).toBe(undefined);
    const { record } = data.createExpense;
    expect(record).toEqual({
      id: expect.any(String),
      spentDate: "2026-12-24",
      amountYen: 5400,
      category: "HOSPITAL",
      memo: "2匹分",
      cats: [{ id: "cat-1" }, { id: "cat-2" }],
      hospitalVisits: [{ id: "v1" }],
      household: { id: "house-1" },
    });

    const byForm = await createExpense(
      "house-1",
      expenseFormSchema.parse({
        ...INPUT,
        category: "hospital",
        hospitalVisitIds: ["v2"],
        catIds: ["cat-1"],
      }),
      userActor(user),
      TEST_D1,
    );
    const contentOf = async (id: string) => {
      const {
        id: _id,
        createdAt: _c,
        updatedAt: _u,
        ...content
      } = (await getExpenseRecordForUser(user.id, id, TEST_D1)) ??
      ({} as never);
      const catIds = await listCatIdsByExpenseRecords([id], TEST_D1);
      return { ...content, catIds: catIds.get(id) };
    };
    expect(await contentOf(record.id)).toEqual(
      await contentOf("id" in byForm ? byForm.id : ""),
    );
  });

  it("編集では、指定した項目だけを変え、紐付けは null で外す", async () => {
    const { record } = (await create(INPUT)).data.createExpense;

    const { data } = await update(record.id, { amountYen: 6000 });
    expect(data.updateExpense.record).toEqual({ ...record, amountYen: 6000 });

    const unlinked = await update(record.id, {
      catIds: null,
      hospitalVisitIds: null,
      memo: null,
    });
    expect(unlinked.data.updateExpense.record).toEqual({
      ...record,
      amountYen: 6000,
      memo: null,
      cats: [],
      hospitalVisits: [],
    });
  });

  it("カテゴリを病院以外に変えると、通院の記録との紐付けを外す", async () => {
    const { record } = (await create(INPUT)).data.createExpense;

    const { data } = await update(record.id, { category: "MEDICINE" });

    expect(data.updateExpense.record).toMatchObject({
      category: "MEDICINE",
      hospitalVisits: [],
      cats: record.cats,
    });
  });

  it("追加・編集・削除の履歴を残し、削除した記録は読めない", async () => {
    const { record } = (await create(INPUT)).data.createExpense;
    await update(record.id, { memo: null });
    const remove = () =>
      executeGraphql(user, "mutation ($id: ID!) { deleteExpense(id: $id) }", {
        id: record.id,
      });

    expect((await remove()).data).toEqual({ deleteExpense: record.id });

    expect(await db.select().from(recordChangeLogs)).toMatchObject(
      ["create", "update", "delete"].map((action) => ({
        recordType: "expense",
        recordId: record.id,
        action,
        userId: "user-1",
      })),
    );
    expect(errorCodeOf(await remove())).toBe("NOT_FOUND");
    const { data } = await executeGraphql(
      user,
      '{ hospitalVisit(catId: "cat-1", id: "v1") { id expense { id } } }',
    );
    expect(data.hospitalVisit).toEqual({ id: "v1", expense: null });
  });

  it("同じ家の人は書き込める。所属していない家の支出は、存在しないものと同じ応答にする", async () => {
    await insertExpense({ id: "e1", date: "2026-12-24" });
    await insertExpense({
      id: "other",
      date: "2026-12-24",
      householdId: "house-2",
    });
    const read = (id: string) =>
      executeGraphql(user, "query ($id: ID!) { expense(id: $id) { id } }", {
        id,
      });
    const remove = (id: string) =>
      executeGraphql(user, "mutation ($id: ID!) { deleteExpense(id: $id) }", {
        id,
      });

    expect((await read("e1")).data.expense).toEqual({ id: "e1" });
    for (const request of [
      read,
      remove,
      (id: string) => update(id, { amountYen: 1 }),
    ]) {
      const other = await request("other");
      expect(errorCodeOf(other)).toBe("NOT_FOUND");
      expect(other.errors?.[0].message).toBe(
        (await request("none")).errors?.[0].message,
      );
    }
    for (const householdId of ["house-2", "none"]) {
      expect(errorCodeOf(await create({ ...INPUT, householdId }))).toBe(
        "NOT_FOUND",
      );
    }
    expect(await db.select().from(expenseRecords)).toMatchObject([
      { id: "e1", deletedAt: null },
      { id: "other", amountYen: 1000, deletedAt: null },
    ]);
  });

  it("紐付けられないねこ・通院は、画面と同じ文言を項目ごとに返す", async () => {
    const { record } = (await create({ ...INPUT, hospitalVisitIds: [] })).data
      .createExpense;
    await create({ ...INPUT, hospitalVisitIds: ["v2"] });
    const cases = [
      {
        input: { catIds: ["other"] },
        catIds: ["関連するねこが見つかりませんでした。選び直してください"],
      },
      {
        input: { catIds: ["memorial"] },
        catIds: ["メモリーに移したねこは、関連するねこに新しく加えられません"],
      },
      {
        input: { hospitalVisitIds: ["v-other-house"] },
        hospitalVisitIds: [
          "通院記録が見つかりませんでした。選び直してください",
        ],
      },
      {
        input: { hospitalVisitIds: ["v-other-day"] },
        hospitalVisitIds: [
          "支出日と同じ日の通院記録だけを紐付けられます。選び直してください",
        ],
      },
      {
        input: { hospitalVisitIds: ["v2"] },
        hospitalVisitIds: [
          "ほかの支出記録に紐付いている通院記録があります。選び直してください",
        ],
      },
    ];

    for (const { input, ...fieldErrors } of cases) {
      const results = [
        await create({ ...INPUT, hospitalVisitIds: [], ...input }),
        await update(record.id, input),
      ];
      for (const { errors } of results) {
        expect(errors?.[0].extensions).toEqual({
          code: "BAD_USER_INPUT",
          fieldErrors,
        });
      }
    }
    expect(await db.select().from(expenseRecords)).toHaveLength(2);
  });

  it("もう関連しているメモリーのねこは、編集しても残せる", async () => {
    await insertExpense({
      id: "e1",
      date: "2026-11-01",
      catIds: ["memorial"],
    });

    const { data } = await update("e1", { catIds: ["memorial", "cat-1"] });

    expect(ids(data.updateExpense.record.cats).sort()).toEqual([
      "cat-1",
      "memorial",
    ]);
  });

  it("入力のエラーは、画面と同じ文言を項目ごとに返す", async () => {
    const { errors } = await create({
      ...INPUT,
      spentDate: "2026-02-30",
      amountYen: 100_000_000,
    });

    expect(errors?.[0].extensions).toEqual({
      code: "BAD_USER_INPUT",
      fieldErrors: {
        spentDate: ["支出日の形式が正しくありません"],
        amountYen: ["金額が大きすぎます"],
      },
    });
  });

  it("写真を添付し、省略した編集では残す", async () => {
    const { bucket } = createFakeBucket(["pending/receipt"]);
    await db.insert(mediaAssets).values({
      id: "receipt",
      uploadedByUserId: "user-1",
      recordType: "pending",
      recordId: "receipt",
      objectKey: "pending/receipt",
      mimeType: "image/png",
      sizeBytes: 1000,
    });
    const save = `mutation ($input: CreateExpenseInput!) {
      createExpense(input: $input) { mediaError { message } record { id media { id } } }
    }`;

    const { data } = await executeGraphql(
      user,
      save,
      {
        input: {
          householdId: "house-1",
          ...INPUT,
          mediaAssetIds: ["receipt"],
        },
      },
      { env: { MEDIA_BUCKET: bucket } },
    );

    expect(data.createExpense).toMatchObject({
      mediaError: null,
      record: { media: [{ id: "receipt" }] },
    });
    await update(data.createExpense.record.id, { memo: null });
    expect(
      await db
        .select()
        .from(mediaAssets)
        .where(eq(mediaAssets.recordId, data.createExpense.record.id)),
    ).toHaveLength(1);
  });
});

describe("支出の記録の読み取り", () => {
  it("家の支出と、ねこに関連する支出を、支出日の新しい順にページに分けて読む", async () => {
    await insertExpense({ id: "e1", date: "2026-11-30", catIds: ["cat-1"] });
    await insertExpense({ id: "e2", date: "2026-12-01" });
    await insertExpense({
      id: "e3",
      date: "2026-12-24",
      catIds: ["cat-1", "cat-2"],
    });
    await insertExpense({ id: "e4", date: "2026-12-31", catIds: ["cat-1"] });
    await insertExpense({
      id: "deleted",
      date: "2026-12-10",
      catIds: ["cat-1"],
      deletedAt: new Date(),
    });
    // 別の家の支出は、ねこが紐付いていても返さない
    await insertExpense({
      id: "other",
      date: "2026-12-10",
      householdId: "house-2",
      catIds: ["cat-1", "other"],
    });
    const LIST = `
      expenses(first: $first, after: $after, from: $from, to: $to) {
        totalCount pageInfo { hasNextPage endCursor } edges { node { id } }
      }`;
    const read = async (variables: Record<string, unknown> = {}) => {
      const { data, errors } = await executeGraphql(
        user,
        `query ($first: Int, $after: String, $from: LocalDate, $to: LocalDate) {
          household(id: "house-1") { ${LIST} }
          cat(id: "cat-1") { ${LIST} }
        }`,
        variables,
      );
      expect(errors).toBe(undefined);
      const [household, cat] = [data.household, data.cat].map(
        ({ expenses }) => ({
          ids: expenses.edges.map(
            ({ node }: { node: { id: string } }) => node.id,
          ),
          total: expenses.totalCount,
          next: expenses.pageInfo.hasNextPage,
          cursor: expenses.pageInfo.endCursor,
        }),
      );
      return { household, cat };
    };

    expect(await read()).toMatchObject({
      household: { ids: ["e4", "e3", "e2", "e1"], total: 4, next: false },
      cat: { ids: ["e4", "e3", "e1"], total: 3, next: false },
    });
    const december = { from: "2026-12-01", to: "2026-12-31" };
    const first = await read({ ...december, first: 1 });
    expect(first).toMatchObject({
      household: { ids: ["e4"], total: 3, next: true },
      cat: { ids: ["e4"], total: 2, next: true },
    });
    expect(
      await read({ ...december, first: 2, after: first.cat.cursor }),
    ).toMatchObject({
      household: { ids: ["e3", "e2"], next: false },
      cat: { ids: ["e3"], total: 2, next: false },
    });
  });

  it("月ごとの合計を、カテゴリの金額の多い順に返す", async () => {
    await insertExpense({ id: "e1", date: "2026-11-30", amountYen: 100 });
    await insertExpense({ id: "e2", date: "2026-12-01", amountYen: 200 });
    await insertExpense({ id: "e3", date: "2026-12-31", amountYen: 300 });
    await insertExpense({
      id: "e4",
      date: "2026-12-24",
      amountYen: 900,
      category: "hospital",
      catIds: ["cat-1"],
    });
    await insertExpense({ id: "e5", date: "2027-01-01", amountYen: 1 });
    await insertExpense({
      id: "deleted",
      date: "2026-12-24",
      deletedAt: new Date(),
    });

    const MONTHS = `expenseMonths(from: "2026-11-01", to: "2026-12-31") {
      year month amountYen count categories { category amountYen }
    }`;
    const { data } = await executeGraphql(
      user,
      `{ household(id: "house-1") { ${MONTHS} } cat(id: "cat-1") { ${MONTHS} } }`,
    );

    const hospital = { category: "HOSPITAL", amountYen: 900 };
    expect(data.household.expenseMonths).toEqual([
      {
        year: 2026,
        month: 11,
        amountYen: 100,
        count: 1,
        categories: [{ category: "FOOD", amountYen: 100 }],
      },
      {
        year: 2026,
        month: 12,
        amountYen: 1400,
        count: 3,
        categories: [hospital, { category: "FOOD", amountYen: 500 }],
      },
    ]);
    expect(data.cat.expenseMonths).toEqual([
      {
        year: 2026,
        month: 12,
        amountYen: 900,
        count: 1,
        categories: [hospital],
      },
    ]);
  });

  it("月の合計が Int の範囲を超えても返せる", async () => {
    for (let i = 0; i < 22; i++) {
      await insertExpense({
        id: `e${i}`,
        date: "2026-12-24",
        catIds: [],
        amountYen: 99_999_999,
      });
    }

    const { data, errors } = await executeGraphql(
      user,
      `{ household(id: "house-1") { expenseMonths {
        amountYen categories { amountYen }
      } } }`,
    );

    expect(errors).toBe(undefined);
    const amountYen = 22 * 99_999_999;
    expect(data.household.expenseMonths).toEqual([
      { amountYen, categories: [{ amountYen }] },
    ]);
  });

  it("ねこ・通院とのつながりを読む。支出が増えても D1 への往復は増えない", async () => {
    const link = (expenseRecordId: string, hospitalVisitId: string) =>
      db
        .insert(expenseRecordHospitalVisits)
        .values({ expenseRecordId, hospitalVisitId });
    await insertExpense({ id: "e1", date: "2026-12-24", catIds: ["cat-1"] });
    await link("e1", "v1");
    const read = () =>
      executeGraphql(
        user,
        `{ household(id: "house-1") { expenses { edges { node {
          id cats { id name } hospitalVisits { id cat { name } expense { id } }
        } } } } }`,
      );
    queries.length = 0;
    await read();
    const queryCount = queries.length;

    await link("e1", "v2");
    await insertExpense({ id: "e2", date: "2026-12-23", catIds: ["cat-2"] });
    await link("e2", "v-other-day");
    queries.length = 0;
    const { data, errors } = await read();

    expect(errors).toBe(undefined);
    expect(queries).toHaveLength(queryCount);
    expect(
      data.household.expenses.edges.map(({ node }: { node: unknown }) => node),
    ).toEqual([
      {
        id: "e1",
        cats: [{ id: "cat-1", name: "たま" }],
        hospitalVisits: [
          { id: "v2", cat: { name: "みけ" }, expense: { id: "e1" } },
          { id: "v1", cat: { name: "たま" }, expense: { id: "e1" } },
        ],
      },
      {
        id: "e2",
        cats: [{ id: "cat-2", name: "みけ" }],
        hospitalVisits: [
          { id: "v-other-day", cat: { name: "たま" }, expense: { id: "e2" } },
        ],
      },
    ]);
  });
});

describe("通院と支出を紐付ける候補", () => {
  const visits = (args: string) =>
    executeGraphql(
      user,
      `{ linkableHospitalVisits(${args}) { id expense { id } } }`,
    );
  const expenses = (args: string) =>
    executeGraphql(user, `{ linkableExpenses(${args}) { id } }`);

  it("支出日と同じ日の、家のねこの通院を返す。編集中の支出に紐付いた通院は、日付がずれていても含める", async () => {
    await insertExpense({ id: "e1", date: "2026-12-24" });
    await db.insert(expenseRecordHospitalVisits).values({
      expenseRecordId: "e1",
      hospitalVisitId: "v-other-day",
    });

    expect(
      (await visits('householdId: "house-1", date: "2026-12-24"')).data,
    ).toEqual({
      linkableHospitalVisits: [
        { id: "v2", expense: null },
        { id: "v1", expense: null },
      ],
    });
    expect(
      (
        await visits(
          'householdId: "house-1", date: "2026-12-24", expenseId: "e1"',
        )
      ).data.linkableHospitalVisits,
    ).toEqual([
      { id: "v-other-day", expense: { id: "e1" } },
      { id: "v2", expense: null },
      { id: "v1", expense: null },
    ]);
  });

  it("受診日と同じ日の、病院の支出だけを返す", async () => {
    await insertExpense({ id: "food", date: "2026-12-24" });
    const hospital = { category: "hospital" as const };
    await insertExpense({ id: "e1", date: "2026-12-24", ...hospital });
    await insertExpense({ id: "other-day", date: "2026-12-23", ...hospital });
    await insertExpense({
      id: "other-house",
      date: "2026-12-24",
      householdId: "house-2",
      ...hospital,
    });

    expect(
      (await expenses('householdId: "house-1", date: "2026-12-24"')).data,
    ).toEqual({ linkableExpenses: [{ id: "e1" }] });
  });

  it("所属していない家は NOT_FOUND、暦にない日付は入力のエラーにする", async () => {
    for (const read of [visits, expenses]) {
      expect(
        errorCodeOf(await read('householdId: "house-2", date: "2026-12-24"')),
      ).toBe("NOT_FOUND");
      expect(
        (await read('householdId: "house-1", date: "2026-02-30"')).errors?.[0]
          .extensions,
      ).toEqual({
        code: "BAD_USER_INPUT",
        fieldErrors: { date: ["日付の形式が正しくありません"] },
      });
    }
  });
});
