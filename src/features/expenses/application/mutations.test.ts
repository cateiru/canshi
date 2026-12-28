// @vitest-environment node

import { eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/sql-js";
import { migrate } from "drizzle-orm/sql-js/migrator";
import initSqlJs, { type Database } from "sql.js";
import {
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";
import { D1_MAX_BOUND_PARAMETERS } from "@/db/batch";
import type { getDb } from "@/db/client";
import {
  cats,
  expenseRecordCats,
  expenseRecordHospitalVisits,
  expenseRecords,
  hospitalVisits,
  householdMembers,
  households,
  users,
} from "@/db/schema";
import { TEST_D1 } from "@/db/testing/testDb";
import { hospitalVisitFormSchema } from "@/features/hospital-visits/domain/schema";
import { expenseFormSchema } from "../domain/schema";

/** 記録を操作した人（履歴の確認以外では中身を問わない） */
const actor = { userId: "user-1", mcpClientId: null, apiTokenId: null };

let db: ReturnType<typeof getDb>;
let sqlite: Database;
let SQL: Awaited<ReturnType<typeof initSqlJs>>;
vi.mock("@/db/client", () => ({ getDb: () => db }));
vi.mock("@/features/media/infrastructure/storage", () => ({
  deleteMediaAssetsByRecord: vi.fn(),
}));

const { createExpense, updateExpense, deleteExpense } = await import(
  "./mutations"
);
const {
  getExpenseRecordForUser,
  listCatIdsByExpenseRecords,
  listExpenseRecordsByHospitalVisitIds,
  listHospitalExpenseRecordsOnDate,
  listHospitalVisitIdsByExpenseRecords,
} = await import("../infrastructure/queries");
const { createHospitalVisit, updateHospitalVisit, deleteHospitalVisit } =
  await import("@/features/hospital-visits/application/mutations");
const { listHospitalVisitsByIds, listHospitalVisitsOnDate } = await import(
  "@/features/hospital-visits/infrastructure/queries"
);
const { deleteMediaAssetsByRecord } = await import(
  "@/features/media/infrastructure/storage"
);

function expenseInput(values: Record<string, string | string[]> = {}) {
  return expenseFormSchema.parse({
    spentDate: "2026-09-15",
    amountYen: "1280",
    category: "food",
    ...values,
  });
}
/** 支出を保存し、その ID を返す */
async function addExpense(
  values?: Record<string, string | string[]>,
  householdId = "household-1",
): Promise<string> {
  const saved = await createExpense(
    householdId,
    expenseInput(values),
    actor,
    TEST_D1,
  );
  if (!("id" in saved)) throw new Error(JSON.stringify(saved));
  return saved.id;
}
function visitInput(values: Record<string, string> = {}) {
  return hospitalVisitFormSchema.parse({
    visitedDate: "2026-09-15",
    visitedTime: "10:00",
    reason: "健診",
    expenseAmountYen: "5500",
    ...values,
  });
}
/** 通院した猫と、その家 */
async function visitedCat(id: string) {
  const [cat] = await db.select().from(cats).where(eq(cats.id, id));
  return { id, householdId: cat.householdId as string };
}
async function createVisit(catId: string, values?: Record<string, string>) {
  return createHospitalVisit(
    await visitedCat(catId),
    visitInput(values),
    actor,
    TEST_D1,
  );
}
async function updateVisit(
  catId: string,
  id: string,
  values?: Record<string, string>,
) {
  return updateHospitalVisit(
    await visitedCat(catId),
    id,
    visitInput(values),
    actor,
    TEST_D1,
  );
}
/** 家の支出記録と、紐付く猫・通院記録。なければ null */
async function getExpenseById(householdId: string, id: string) {
  const userId = householdId === "household-1" ? "user-1" : "user-2";
  const record = await getExpenseRecordForUser(userId, id, TEST_D1);
  if (!record) return null;
  const [catIds, hospitalVisitIds] = await Promise.all([
    listCatIdsByExpenseRecords([id], TEST_D1),
    listHospitalVisitIdsByExpenseRecords([id], TEST_D1),
  ]);
  return {
    ...record,
    catIds: catIds.get(id) ?? [],
    hospitalVisitIds: hospitalVisitIds.get(id) ?? [],
  };
}
/** 通院記録の病院代として紐付く支出記録 */
async function getExpenseByHospitalVisitId(visitId: string) {
  const byVisitId = await listExpenseRecordsByHospitalVisitIds(
    [visitId],
    TEST_D1,
  );
  return byVisitId.get(visitId) ?? null;
}
async function addCat(id: string, householdId = "household-1") {
  await db.insert(cats).values({ id, name: id, sex: "unknown", householdId });
}

beforeAll(async () => {
  SQL = await initSqlJs();
});
beforeEach(async () => {
  vi.clearAllMocks();
  sqlite = new SQL.Database();
  const raw = drizzle(sqlite);
  await migrate(raw, { migrationsFolder: "./drizzle" });
  sqlite.run("PRAGMA foreign_keys = ON");
  // 実際の SQLite トランザクションで、D1 の batch とパラメーター上限を再現する。
  const batch = async (
    statements: (PromiseLike<unknown> & { toSQL(): { params: unknown[] } })[],
  ) => {
    sqlite.run("BEGIN");
    try {
      const results: unknown[] = [];
      for (const statement of statements) {
        expect(statement.toSQL().params.length).toBeLessThanOrEqual(
          D1_MAX_BOUND_PARAMETERS,
        );
        results.push(await statement);
      }
      sqlite.run("COMMIT");
      return results;
    } catch (error) {
      sqlite.run("ROLLBACK");
      throw error;
    }
  };
  db = Object.assign(raw, { batch }) as unknown as ReturnType<typeof getDb>;
  await db.insert(users).values([
    { id: "user-1", name: "管理者" },
    { id: "user-2", name: "別の家の人" },
  ]);
  await db.insert(households).values([
    { id: "household-1", name: "わが家" },
    { id: "household-2", name: "別の家" },
  ]);
  await db.insert(householdMembers).values([
    { householdId: "household-1", userId: "user-1" },
    { householdId: "household-2", userId: "user-2" },
  ]);
  await addCat("tama");
  await addCat("mike");
});
afterEach(() => sqlite.close());

describe("支出の保存", () => {
  it("別の家の猫は関連する猫に選べない", async () => {
    await addCat("kuro", "household-2");

    const result = await createExpense(
      "household-1",
      expenseInput({ catIds: ["tama", "kuro"] }),
      actor,
      TEST_D1,
    );

    expect(result).toEqual({
      fieldErrors: {
        catIds: ["関連するねこが見つかりませんでした。選び直してください"],
      },
    });
    expect(await db.select().from(expenseRecords)).toEqual([]);
  });

  it("複数の猫に関連付けても全体の支出は重複しない", async () => {
    const id = await addExpense({ catIds: ["tama", "mike", "tama"] });
    expect(await getExpenseById("household-1", id)).toMatchObject({
      amountYen: 1280,
      catIds: expect.arrayContaining(["tama", "mike"]),
    });
    expect(await db.select().from(expenseRecords)).toHaveLength(1);
  });

  it("編集で猫を外すと、共通の支出として残る", async () => {
    const id = await addExpense({ catIds: ["tama"] });
    await updateExpense(
      "household-1",
      id,
      expenseInput({ amountYen: "0" }),
      actor,
      TEST_D1,
    );
    expect(await getExpenseById("household-1", id)).toMatchObject({
      amountYen: 0,
      catIds: [],
    });
  });

  it("存在しない猫では保存しない", async () => {
    expect(
      await createExpense(
        "household-1",
        expenseInput({ catIds: ["missing"] }),
        actor,
        TEST_D1,
      ),
    ).toHaveProperty("fieldErrors.catIds");
    expect(await db.select().from(expenseRecords)).toEqual([]);
  });

  it("猫の関連付けをD1の上限内に分割して保存・更新できる", async () => {
    const ids = Array.from({ length: 101 }, (_, i) => `cat-${i}`);
    for (const id of ids) await addCat(id);
    const id = await addExpense({ catIds: ids });
    expect((await getExpenseById("household-1", id))?.catIds).toHaveLength(101);
    await updateExpense(
      "household-1",
      id,
      expenseInput({ catIds: ids.slice(0, 51) }),
      actor,
      TEST_D1,
    );
    expect((await getExpenseById("household-1", id))?.catIds).toHaveLength(51);
  });

  it("削除すると論理削除し、添付メディアと猫への関連付けは残す", async () => {
    const id = await addExpense({ catIds: ["tama"] });
    expect(await deleteExpense("household-1", id, actor, TEST_D1)).toBe(true);
    expect(deleteMediaAssetsByRecord).not.toHaveBeenCalled();
    expect(await getExpenseById("household-1", id)).toBeNull();
    const [row] = await db
      .select({ deletedAt: expenseRecords.deletedAt })
      .from(expenseRecords)
      .where(eq(expenseRecords.id, id));
    expect(row.deletedAt).toBeInstanceOf(Date);
    expect(await db.select().from(expenseRecordCats)).toEqual([
      { expenseRecordId: id, catId: "tama" },
    ]);
    // 削除済みの支出は、もう一度削除・更新できない
    expect(
      await updateExpense(
        "household-1",
        id,
        expenseInput({ catIds: ["tama"] }),
        actor,
        TEST_D1,
      ),
    ).toHaveProperty("formError");
  });
});

describe("家ごとの支出", () => {
  async function createKuroExpense() {
    await addCat("kuro", "household-2");
    const savedRecordId = await addExpense(
      { catIds: ["kuro"], amountYen: "500" },
      "household-2",
    );
    return savedRecordId;
  }

  it("別の家の支出は取得・編集・削除できない", async () => {
    const kuroExpenseId = await createKuroExpense();

    expect(await getExpenseById("household-1", kuroExpenseId)).toBeNull();
    expect(
      await updateExpense(
        "household-1",
        kuroExpenseId,
        expenseInput({ amountYen: "1" }),
        actor,
        TEST_D1,
      ),
    ).toEqual({ formError: "支出記録が見つかりませんでした" });
    expect(
      await deleteExpense("household-1", kuroExpenseId, actor, TEST_D1),
    ).toBe(false);
    expect(deleteMediaAssetsByRecord).not.toHaveBeenCalled();
    expect(await getExpenseById("household-2", kuroExpenseId)).toMatchObject({
      amountYen: 500,
      catIds: ["kuro"],
    });
  });

  it("通院記録の病院代は、通院した猫の家の支出として作る", async () => {
    await addCat("kuro", "household-2");
    const kuroVisit = await addVisit("kuro", { expenseAmountYen: "3000" });
    expect(await getExpenseByHospitalVisitId(kuroVisit)).toMatchObject({
      householdId: "household-2",
      amountYen: 3000,
    });
  });
});

describe("通院記録と病院代の連携", () => {
  it("通院記録と支出を作成し、再編集でも支出を増やさない", async () => {
    const id = await addVisit("tama", { expenseAmountYen: "5500" });
    const expense = await getExpenseByHospitalVisitId(id);
    expect(expense).toMatchObject({
      amountYen: 5500,
      category: "hospital",
      spentAt: new Date("2026-09-15T00:00:00Z"),
    });
    await updateExpense(
      "household-1",
      expense?.id as string,
      expenseInput({
        category: "hospital",
        memo: "処方薬",
        catIds: ["mike"],
        hospitalVisitIds: [id],
      }),
      actor,
      TEST_D1,
    );
    await updateVisit("tama", id, {
      expenseAmountYen: "6200",
      visitedDate: "2026-09-16",
    });
    expect(
      await getExpenseById("household-1", expense?.id as string),
    ).toMatchObject({
      amountYen: 6200,
      category: "hospital",
      memo: "処方薬",
      // 紐付いた通院記録の猫は外せない
      catIds: expect.arrayContaining(["tama", "mike"]),
      hospitalVisitIds: [id],
      spentAt: new Date("2026-09-16T00:00:00Z"),
    });
    expect(await db.select().from(expenseRecords)).toHaveLength(1);
  });

  it("0円の病院代は保存し、空欄にした場合は支出だけ論理削除する", async () => {
    const id = await addVisit("tama", { expenseAmountYen: "0" });
    const expense = await getExpenseByHospitalVisitId(id);
    expect(expense?.amountYen).toBe(0);
    await updateVisit("tama", id, { expenseAmountYen: "" });
    expect(await getExpenseByHospitalVisitId(id)).toBeNull();
    expect(
      await getExpenseById("household-1", expense?.id as string),
    ).toBeNull();
    // 添付の写真は残す
    expect(deleteMediaAssetsByRecord).not.toHaveBeenCalled();
    expect(await db.select().from(expenseRecords)).toHaveLength(1);
    expect(await db.select().from(hospitalVisits)).toHaveLength(1);
  });

  it("通院記録を削除しても支出と関連する猫は残る", async () => {
    const id = await addVisit("tama", { expenseAmountYen: "5500" });
    const expense = await getExpenseByHospitalVisitId(id);
    await deleteHospitalVisit("tama", id, actor, TEST_D1);
    expect(
      await getExpenseById("household-1", expense?.id as string),
    ).toMatchObject({
      hospitalVisitIds: [],
      catIds: ["tama"],
    });
  });

  it("別の猫の通院記録に対して連携支出を変更しない", async () => {
    const id = await addVisit("tama", { expenseAmountYen: "5500" });
    expect(await updateVisit("mike", id)).toHaveProperty("error");
    await deleteHospitalVisit("mike", id, actor, TEST_D1);
    expect((await getExpenseByHospitalVisitId(id))?.amountYen).toBe(5500);
    expect(deleteMediaAssetsByRecord).not.toHaveBeenCalled();
  });

  it("支出の作成に失敗した場合、通院記録も保存しない", async () => {
    sqlite.run(
      "CREATE TRIGGER reject_expense BEFORE INSERT ON expense_records BEGIN SELECT RAISE(ABORT, 'expense failure'); END",
    );
    await expect(createVisit("tama")).rejects.toThrow();
    expect(await db.select().from(hospitalVisits)).toEqual([]);
    expect(await db.select().from(expenseRecords)).toEqual([]);
  });

  it("病院代の更新に失敗した場合、通院記録の変更も戻す", async () => {
    const id = await addVisit("tama", { expenseAmountYen: "5500" });
    sqlite.run(
      "CREATE TRIGGER reject_expense_update BEFORE UPDATE ON expense_records BEGIN SELECT RAISE(ABORT, 'expense failure'); END",
    );
    await expect(
      updateVisit("tama", id, { reason: "再診", expenseAmountYen: "6000" }),
    ).rejects.toThrow();
    const [visit] = await db
      .select()
      .from(hospitalVisits)
      .where(eq(hospitalVisits.id, id));
    expect(visit.reason).toBe("健診");
    expect((await getExpenseByHospitalVisitId(id))?.amountYen).toBe(5500);
  });

  it("同じ通院記録への支出の重複をDBでも拒否する", async () => {
    const id = await addVisit("tama", { expenseAmountYen: "5500" });
    const [other] = await db
      .insert(expenseRecords)
      .values({ spentAt: new Date(), amountYen: 100, category: "hospital" })
      .returning();
    await expect(
      db
        .insert(expenseRecordHospitalVisits)
        .values({ expenseRecordId: other.id, hospitalVisitId: id }),
    ).rejects.toThrow();
  });
});

async function addVisit(
  catId: string,
  values?: Record<string, string>,
): Promise<string> {
  const saved = await createVisit(catId, { expenseAmountYen: "", ...values });
  if (!("id" in saved)) throw new Error(saved.error);
  return saved.id;
}

describe("支出記録から通院記録への紐付け", () => {
  it("同じ日の複数の猫の通院記録を 1 件の支出に紐付け、通院した猫も関連付ける", async () => {
    const tamaVisit = await addVisit("tama");
    const mikeVisit = await addVisit("mike");
    const id = await addExpense({
      category: "hospital",
      amountYen: "11000",
      hospitalVisitIds: [tamaVisit, mikeVisit],
    });
    expect(await getExpenseById("household-1", id)).toMatchObject({
      catIds: expect.arrayContaining(["tama", "mike"]),
      hospitalVisitIds: expect.arrayContaining([tamaVisit, mikeVisit]),
    });
    expect((await getExpenseByHospitalVisitId(mikeVisit))?.id).toBe(id);
    const linkable = await listHospitalVisitsOnDate(
      "household-1",
      "2026-09-15",
      undefined,
      TEST_D1,
    );
    expect(linkable).toHaveLength(2);
    expect(linkable).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          id: tamaVisit,
          catName: "tama",
          expenseRecordId: id,
        }),
        expect.objectContaining({
          id: mikeVisit,
          catName: "mike",
          expenseRecordId: id,
        }),
      ]),
    );
    expect(
      await listHospitalVisitsOnDate(
        "household-1",
        "2026-09-14",
        undefined,
        TEST_D1,
      ),
    ).toEqual([]);
  });

  it("別の家の猫の通院記録は、同じ日でも候補に含めず、紐付けられない", async () => {
    await addCat("kuro", "household-2");
    const kuroVisit = await addVisit("kuro");
    const tamaVisit = await addVisit("tama");

    expect(
      (
        await listHospitalVisitsOnDate(
          "household-1",
          "2026-09-15",
          undefined,
          TEST_D1,
        )
      ).map((visit) => visit.id),
    ).toEqual([tamaVisit]);
    expect(
      await createExpense(
        "household-1",
        expenseInput({ category: "hospital", hospitalVisitIds: [kuroVisit] }),
        actor,
        TEST_D1,
      ),
    ).toHaveProperty("fieldErrors.hospitalVisitIds");
    // 支出一覧で表示する、支出に紐付いた通院記録も家で絞り込む
    const visitsById = await listHospitalVisitsByIds(
      "user-1",
      [tamaVisit, kuroVisit],
      TEST_D1,
    );
    expect([...visitsById.keys()]).toEqual([tamaVisit]);
  });

  it("支出日と違う日の通院記録や、ほかの支出に紐付いた通院記録は紐付けない", async () => {
    const otherDayVisit = await addVisit("tama", { visitedDate: "2026-09-14" });
    const linkedVisit = await addVisit("mike", { expenseAmountYen: "3000" });
    expect(
      await createExpense(
        "household-1",
        expenseInput({
          category: "hospital",
          hospitalVisitIds: [otherDayVisit],
        }),
        actor,
        TEST_D1,
      ),
    ).toHaveProperty("fieldErrors.hospitalVisitIds");
    expect(
      await createExpense(
        "household-1",
        expenseInput({ category: "hospital", hospitalVisitIds: [linkedVisit] }),
        actor,
        TEST_D1,
      ),
    ).toHaveProperty("fieldErrors.hospitalVisitIds");
    expect(
      await createExpense(
        "household-1",
        expenseInput({ category: "hospital", hospitalVisitIds: ["missing"] }),
        actor,
        TEST_D1,
      ),
    ).toHaveProperty("fieldErrors.hospitalVisitIds");
    expect(await db.select().from(expenseRecords)).toHaveLength(1);
  });

  it("カテゴリを「病院」以外にすると通院記録との紐付けを外す", async () => {
    const visit = await addVisit("tama", { expenseAmountYen: "5500" });
    const expense = await getExpenseByHospitalVisitId(visit);
    await updateExpense(
      "household-1",
      expense?.id as string,
      expenseInput({
        category: "medicine",
        catIds: ["tama"],
        hospitalVisitIds: [visit],
      }),
      actor,
      TEST_D1,
    );
    expect(
      await getExpenseById("household-1", expense?.id as string),
    ).toMatchObject({
      category: "medicine",
      hospitalVisitIds: [],
    });
  });

  it("支出記録を削除しても通院記録は残り、紐付けだけ外れる", async () => {
    const visit = await addVisit("tama", { expenseAmountYen: "5500" });
    const expense = await getExpenseByHospitalVisitId(visit);
    expect(
      await deleteExpense("household-1", expense?.id as string, actor, TEST_D1),
    ).toBe(true);
    expect(await db.select().from(hospitalVisits)).toHaveLength(1);
    expect(await db.select().from(expenseRecordHospitalVisits)).toEqual([]);
  });
});

describe("複数の通院記録で共有している病院代", () => {
  async function createSharedExpense() {
    const tamaVisit = await addVisit("tama");
    const mikeVisit = await addVisit("mike");
    const savedRecordId = await addExpense({
      category: "hospital",
      amountYen: "11000",
      hospitalVisitIds: [tamaVisit, mikeVisit],
    });
    return { tamaVisit, mikeVisit, expenseId: savedRecordId };
  }

  it("病院代を空にしても支出は削除せず、その通院記録との紐付けだけ外す", async () => {
    const { tamaVisit, mikeVisit, expenseId } = await createSharedExpense();
    await updateVisit("tama", tamaVisit, { expenseAmountYen: "" });
    expect(await getExpenseById("household-1", expenseId)).toMatchObject({
      amountYen: 11000,
      hospitalVisitIds: [mikeVisit],
    });
    expect(deleteMediaAssetsByRecord).not.toHaveBeenCalled();
    expect(await getExpenseByHospitalVisitId(tamaVisit)).toBeNull();
  });

  it("受診日がずれた通院記録も、支出記録の再保存で紐付けが外れない", async () => {
    const { tamaVisit, mikeVisit, expenseId } = await createSharedExpense();
    await updateVisit("tama", tamaVisit, {
      expenseAmountYen: "11000",
      visitedDate: "2026-09-16",
    });
    // 支出フォームは支出日の通院記録に加えて、すでに紐付いている通院記録も候補に出す
    const linkable = await listHospitalVisitsOnDate(
      "household-1",
      "2026-09-15",
      expenseId,
      TEST_D1,
    );
    expect(linkable.map((visit) => visit.id).sort()).toEqual(
      [tamaVisit, mikeVisit].sort(),
    );
    await updateExpense(
      "household-1",
      expenseId,
      expenseInput({
        category: "hospital",
        amountYen: "11000",
        memo: "メモだけ変更",
        hospitalVisitIds: linkable.map((visit) => visit.id),
      }),
      actor,
      TEST_D1,
    );
    expect(await getExpenseById("household-1", expenseId)).toMatchObject({
      memo: "メモだけ変更",
      hospitalVisitIds: expect.arrayContaining([tamaVisit, mikeVisit]),
    });
    expect(
      (await getExpenseById("household-1", expenseId))?.hospitalVisitIds,
    ).toHaveLength(2);
  });

  it("金額の変更は反映し、受診日を変えても支出日は変えない", async () => {
    const { tamaVisit, expenseId } = await createSharedExpense();
    await updateVisit("tama", tamaVisit, {
      expenseAmountYen: "12000",
      visitedDate: "2026-09-16",
    });
    expect(await getExpenseById("household-1", expenseId)).toMatchObject({
      amountYen: 12000,
      spentAt: new Date("2026-09-15T00:00:00Z"),
    });
  });
});

describe("通院記録の作成時に同じ日の支出記録へ紐付ける", () => {
  async function createHospitalExpense(
    values: Record<string, string | string[]> = {},
  ) {
    const savedRecordId = await addExpense({
      category: "hospital",
      amountYen: "11000",
      catIds: [],
      ...values,
    });
    return savedRecordId;
  }

  it("同じ日の「病院」の支出記録だけを候補として返す", async () => {
    const hospitalId = await createHospitalExpense({
      catIds: ["mike"],
      memo: "2匹分",
    });
    await createHospitalExpense({ spentDate: "2026-09-14" });
    await addExpense({ category: "food" });
    expect(
      await listHospitalExpenseRecordsOnDate(
        "household-1",
        "2026-09-15",
        TEST_D1,
      ),
    ).toEqual([
      expect.objectContaining({
        id: hospitalId,
        amountYen: 11000,
        memo: "2匹分",
      }),
    ]);
  });

  it("別の家の病院代は候補に含めず、紐付けられない", async () => {
    await addCat("kuro", "household-2");
    const savedRecordId = await addExpense(
      { category: "hospital", catIds: ["kuro"] },
      "household-2",
    );

    expect(
      await listHospitalExpenseRecordsOnDate(
        "household-1",
        "2026-09-15",
        TEST_D1,
      ),
    ).toEqual([]);
    expect(
      await createVisit("tama", {
        expenseAmountYen: "",
        linkExpenseRecordId: savedRecordId,
      }),
    ).toHaveProperty("error");
    expect(await db.select().from(hospitalVisits)).toEqual([]);
  });

  it("選んだ支出記録に紐付け、通院した猫も関連付ける", async () => {
    const expenseId = await createHospitalExpense();
    const tamaVisit = await addVisit("tama", {
      linkExpenseRecordId: expenseId,
    });
    const mikeVisit = await addVisit("mike", {
      linkExpenseRecordId: expenseId,
    });
    expect(await getExpenseById("household-1", expenseId)).toMatchObject({
      amountYen: 11000,
      catIds: expect.arrayContaining(["tama", "mike"]),
      hospitalVisitIds: expect.arrayContaining([tamaVisit, mikeVisit]),
    });
    expect(await db.select().from(expenseRecords)).toHaveLength(1);
  });

  it("病院代を入力した場合は既存の支出記録に紐付けず、新しく作る", async () => {
    const expenseId = await createHospitalExpense();
    const visit = await addVisit("tama", {
      expenseAmountYen: "3000",
      linkExpenseRecordId: expenseId,
    });
    expect((await getExpenseByHospitalVisitId(visit))?.amountYen).toBe(3000);
    expect(
      (await getExpenseById("household-1", expenseId))?.hospitalVisitIds,
    ).toEqual([]);
  });

  it("別の日やカテゴリの支出記録には紐付けない", async () => {
    const otherDayId = await createHospitalExpense({ spentDate: "2026-09-14" });
    const foodId = await addExpense({ category: "food" });
    for (const linkExpenseRecordId of [otherDayId, foodId, "missing"]) {
      expect(
        await createVisit("tama", {
          expenseAmountYen: "",
          linkExpenseRecordId,
        }),
      ).toHaveProperty("error");
    }
    expect(await db.select().from(hospitalVisits)).toEqual([]);
  });
});

describe("確認の後に記録が論理削除された場合", () => {
  const visitContent = {
    symptomId: null,
    visitedAt: new Date("2026-09-15T10:00:00.000Z"),
    reason: "健診",
    diagnosis: null,
    examinationResults: null,
    treatment: null,
    nextVisitAt: null,
    memo: null,
  };

  it("支出の更新で、削除時に外した通院記録との紐付けを入れ直さない", async () => {
    const tamaVisit = await addVisit("tama");
    const savedRecordId = await addExpense({
      category: "hospital",
      amountYen: "5500",
      catIds: ["tama"],
      hospitalVisitIds: [tamaVisit],
    });
    const id = savedRecordId;
    // 保存前の確認の後、更新の batch より先に別の端末から削除された状態
    expect(await deleteExpense("household-1", id, actor, TEST_D1)).toBe(true);
    const { createExpenseRecordRepository } = await import(
      "../infrastructure/expenseRecordRepository"
    );

    await createExpenseRecordRepository(TEST_D1).update(
      "household-1",
      id,
      {
        spentAt: new Date("2026-09-15T00:00:00.000Z"),
        amountYen: 6000,
        category: "hospital",
        memo: null,
      },
      { catIds: ["tama", "mike"], hospitalVisitIds: [tamaVisit] },
      actor,
    );

    expect(await db.select().from(expenseRecordHospitalVisits)).toEqual([]);
    expect(await db.select().from(expenseRecordCats)).toEqual([
      { expenseRecordId: id, catId: "tama" },
    ]);
    const [row] = await db
      .select({ amountYen: expenseRecords.amountYen })
      .from(expenseRecords)
      .where(eq(expenseRecords.id, id));
    expect(row.amountYen).toBe(5500);
  });

  it("通院記録の更新で、病院代の支出を追加しない", async () => {
    const tamaVisit = await addVisit("tama");
    await deleteHospitalVisit("tama", tamaVisit, actor, TEST_D1);
    const { createHospitalVisitRepository } = await import(
      "@/features/hospital-visits/infrastructure/hospitalVisitRepository"
    );

    await createHospitalVisitRepository(TEST_D1).update(
      "tama",
      tamaVisit,
      visitContent,
      {
        householdId: "household-1",
        amountYen: 3000,
      },
      actor,
    );

    expect(await db.select().from(expenseRecords)).toEqual([]);
    expect(await db.select().from(expenseRecordHospitalVisits)).toEqual([]);
    expect(await db.select().from(expenseRecordCats)).toEqual([]);
  });

  it("通院記録の更新で、病院代の支出を変更・削除しない", async () => {
    const tamaVisit = await addVisit("tama", { expenseAmountYen: "5500" });
    const expense = await getExpenseByHospitalVisitId(tamaVisit);
    // 削除時に紐付けは外れるため、外れる前の状態（通院記録だけが削除済み）を直接作る
    await db
      .update(hospitalVisits)
      .set({ deletedAt: new Date() })
      .where(eq(hospitalVisits.id, tamaVisit));
    const { createHospitalVisitRepository } = await import(
      "@/features/hospital-visits/infrastructure/hospitalVisitRepository"
    );
    const repository = createHospitalVisitRepository(TEST_D1);

    await repository.update(
      "tama",
      tamaVisit,
      visitContent,
      {
        householdId: "household-1",
        amountYen: 8000,
      },
      actor,
    );
    await repository.update(
      "tama",
      tamaVisit,
      visitContent,
      {
        householdId: "household-1",
        amountYen: null,
      },
      actor,
    );

    const [row] = await db
      .select()
      .from(expenseRecords)
      .where(eq(expenseRecords.id, expense?.id as string));
    expect(row).toMatchObject({ amountYen: 5500, deletedAt: null });
    expect(await db.select().from(expenseRecordHospitalVisits)).toHaveLength(1);
  });

  it("通院記録の作成で既存の支出に紐付けるとき、支出が削除済みなら紐付けない", async () => {
    const savedRecordId = await addExpense({
      category: "hospital",
      amountYen: "5500",
      catIds: [],
    });
    const expenseId = savedRecordId;
    await db
      .update(expenseRecords)
      .set({ deletedAt: new Date() })
      .where(eq(expenseRecords.id, expenseId));
    const { createHospitalVisitRepository } = await import(
      "@/features/hospital-visits/infrastructure/hospitalVisitRepository"
    );

    await createHospitalVisitRepository(TEST_D1).add(
      "tama",
      visitContent,
      {
        householdId: "household-1",
        amountYen: null,
        linkExpenseRecordId: expenseId,
      },
      actor,
    );

    expect(await db.select().from(hospitalVisits)).toHaveLength(1);
    expect(await db.select().from(expenseRecordHospitalVisits)).toEqual([]);
    expect(await db.select().from(expenseRecordCats)).toEqual([]);
  });
});
