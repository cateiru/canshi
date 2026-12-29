// @vitest-environment node
import { eq } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createCleaningRecord } from "@/application/cleaning/recordMutations";
import {
  cats,
  cleaningRecords,
  cleaningTargets,
  notifications,
  type User,
} from "@/db/schema";
import { createTestDb, TEST_D1, type TestDb } from "@/db/testing/testDb";
import { cleaningRecordFormSchema } from "@/domain/cleaning/recordSchema";
import { testCatRecordGraphql } from "@/features/graphql/testing/catRecord";
import {
  errorCodeOf,
  executeGraphql,
} from "@/features/graphql/testing/executeGraphql";
import { insertHouseholds } from "@/features/graphql/testing/fixtures";
import { userActor } from "@/features/shared/recordActor";

vi.mock("@/db/client", () => import("@/db/testing/testDb"));

const TARGET = {
  name: "猫砂",
  frequencyValue: 7,
  frequencyUnit: "days" as const,
};
const insertTargets = (db: TestDb) =>
  db.insert(cleaningTargets).values([
    { ...TARGET, id: "target-cat-1", catId: "cat-1" },
    { ...TARGET, id: "target-memorial", catId: "memorial" },
    { ...TARGET, id: "target-other", catId: "other" },
  ]);
const RECORD_INPUT = {
  cleaningTargetId: "target-cat-1",
  performedDate: "2026-12-24",
  performedTime: "07:05",
  memo: "  砂を交換  ",
};

testCatRecordGraphql({
  name: "CleaningRecord",
  table: cleaningRecords,
  prepare: insertTargets,
  values: (performedAt, catId) => ({
    performedAt,
    cleaningTargetId: `target-${catId}`,
  }),
  createInput: RECORD_INPUT,
  updateInput: { memo: "x" },
  hasCatList: false,
});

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

const insertRecords = (
  cleaningTargetId: string,
  times: string[],
  catId = "cat-1",
) =>
  db.insert(cleaningRecords).values(
    times.map((performedAt) => ({
      id: `${cleaningTargetId}-${performedAt.slice(0, 10)}`,
      catId,
      cleaningTargetId,
      performedAt: new Date(performedAt),
    })),
  );

describe("掃除対象", () => {
  const INPUT = {
    name: "  おしっこシート  ",
    frequencyValue: 1,
    frequencyUnit: "MONTHS",
    notifyTime: "20:15",
  };
  const FIELDS =
    "id name frequencyValue frequencyUnit notifyTime isActive nextDueDate";
  const create = (catId: string, input: Record<string, unknown>) =>
    execute(
      `mutation ($catId: ID!, $input: CreateCleaningTargetInput!) {
        saved: createCleaningTarget(catId: $catId, input: $input) { record { ${FIELDS} } }
      }`,
      { catId, input },
    );
  const update = (catId: string, id: string, input: Record<string, unknown>) =>
    execute(
      `mutation ($catId: ID!, $id: ID!, $input: UpdateCleaningTargetInput!) {
        saved: updateCleaningTarget(catId: $catId, id: $id, input: $input) { record { ${FIELDS} } }
      }`,
      { catId, id, input },
    );
  const remove = (catId: string, id: string) =>
    execute(
      `mutation ($catId: ID!, $id: ID!) { deleteCleaningTarget(catId: $catId, id: $id) }`,
      { catId, id },
    );

  it("追加したものが一覧の末尾に並び、指定した項目だけを編集できる", async () => {
    await insertTargets(db);

    const { data, errors } = await create("cat-1", INPUT);

    expect(errors).toBe(undefined);
    const { record } = data.saved;
    expect(record).toEqual({
      ...INPUT,
      id: expect.any(String),
      name: "おしっこシート",
      isActive: true,
      nextDueDate: null,
    });
    const list = await execute(
      '{ cat(id: "cat-1") { cleaningTargets { name } } }',
    );
    expect(list.data.cat.cleaningTargets).toEqual([
      { name: "猫砂" },
      { name: "おしっこシート" },
    ]);

    const updated = await update("cat-1", record.id, {
      isActive: false,
      notifyTime: null,
    });
    expect(updated.data.saved.record).toEqual({
      ...record,
      isActive: false,
      notifyTime: null,
    });
  });

  it("入力のエラーは、画面と同じ文言を項目ごとに返す", async () => {
    const { errors } = await create("cat-1", {
      ...INPUT,
      name: " ",
      frequencyValue: 0,
      notifyTime: "20:10",
    });

    expect(errors?.[0].extensions).toEqual({
      code: "BAD_USER_INPUT",
      fieldErrors: {
        name: ["名前を入力してください"],
        frequencyValue: ["頻度は0より大きい値を入力してください"],
        notifyTime: ["通知時刻は15分刻みの時刻を選択してください"],
      },
    });
    expect(await db.select().from(cleaningTargets)).toEqual([]);
  });

  it("別の猫の掃除対象は、ないものと同じ応答にし、メモリーへ移した猫のものは変えられない", async () => {
    await insertTargets(db);
    const read = (catId: string, id: string) =>
      execute(
        "query ($catId: ID!, $id: ID!) { cleaningTarget(catId: $catId, id: $id) { id } }",
        { catId, id },
      );
    const change = (catId: string, id: string) =>
      update(catId, id, { name: "x" });

    for (const request of [read, change, remove]) {
      expect(errorCodeOf(await request("other", "target-other"))).toBe(
        "NOT_FOUND",
      );
      expect((await request("cat-1", "target-other")).errors?.[0].message).toBe(
        (await request("cat-1", "none")).errors?.[0].message,
      );
    }
    expect((await read("memorial", "target-memorial")).errors).toBe(undefined);
    for (const result of [
      await create("memorial", INPUT),
      await change("memorial", "target-memorial"),
      await remove("memorial", "target-memorial"),
    ]) {
      expect(errorCodeOf(result)).toBe("FORBIDDEN");
    }
    expect(
      (await db.select().from(cleaningTargets)).map(({ name }) => name),
    ).toEqual(["猫砂", "猫砂", "猫砂"]);
  });

  it("削除すると、記録も一緒に消える", async () => {
    await insertTargets(db);
    await insertRecords("target-cat-1", ["2026-12-01T08:00:00Z"]);

    const { data } = await remove("cat-1", "target-cat-1");

    expect(data).toEqual({ deleteCleaningTarget: "target-cat-1" });
    expect(await db.select().from(cleaningRecords)).toEqual([]);
  });

  it("ひな形を返す", async () => {
    const { data } = await execute(
      "{ cleaningTargetPresets { name frequencyValue frequencyUnit } }",
    );

    expect(data.cleaningTargetPresets).toEqual([
      { name: "猫砂", frequencyValue: 7, frequencyUnit: "DAYS" },
      { name: "おしっこシート", frequencyValue: 1, frequencyUnit: "DAYS" },
    ]);
  });

  it("前回の実施日・次回の予定・記録を、掃除対象ごとに読む。増えても D1 への往復は増えない", async () => {
    await insertTargets(db);
    await insertRecords("target-cat-1", [
      "2026-12-01T08:00:00Z",
      "2026-12-17T18:59:00Z",
    ]);
    await db.insert(cleaningRecords).values({
      id: "deleted",
      catId: "cat-1",
      cleaningTargetId: "target-cat-1",
      performedAt: new Date("2026-12-20T08:00:00Z"),
      deletedAt: new Date(),
    });
    const read = () =>
      execute(`{ cats { id cleaningTargets {
        id lastPerformedDate lastPerformedTime nextDueDate nextDueTime isOverdue
        records(first: 1) { totalCount edges { node { id cleaningTarget { name } } } }
      } } }`);
    queries.length = 0;
    const { data, errors } = await read();
    const queryCount = queries.length;

    expect(errors).toBe(undefined);
    const targetsOf = (result: typeof data, catId: string) =>
      result.cats.find(({ id }: { id: string }) => id === catId)
        .cleaningTargets;
    expect(targetsOf(data, "cat-1")).toEqual([
      {
        id: "target-cat-1",
        lastPerformedDate: "2026-12-17",
        lastPerformedTime: "18:59",
        nextDueDate: "2026-12-24",
        nextDueTime: "18:59",
        isOverdue: true,
        records: {
          totalCount: 2,
          edges: [
            {
              node: {
                id: "target-cat-1-2026-12-17",
                cleaningTarget: { name: "猫砂" },
              },
            },
          ],
        },
      },
    ]);
    expect(targetsOf(data, "memorial")).toMatchObject([
      { lastPerformedDate: null, nextDueDate: null, isOverdue: false },
    ]);

    await db.insert(cats).values({
      id: "cat-2",
      name: "みけ",
      sex: "female",
      householdId: "house-1",
    });
    await db.insert(cleaningTargets).values([
      {
        ...TARGET,
        id: "t2",
        catId: "cat-1",
        sortOrder: 1,
        notifyTime: "20:00",
      },
      { ...TARGET, id: "t3", catId: "cat-2" },
    ]);
    await insertRecords("t2", ["2026-12-17T08:00:00Z"]);
    await insertRecords("t3", ["2026-12-23T08:00:00Z"], "cat-2");
    queries.length = 0;
    const more = await read();

    expect(queries).toHaveLength(queryCount);
    expect(targetsOf(more.data, "cat-1")[1]).toMatchObject({
      id: "t2",
      nextDueDate: "2026-12-24",
      nextDueTime: "20:00",
      isOverdue: false,
    });
  });

  it("カレンダーは、期間内の掃除した日と回数を返す", async () => {
    await insertTargets(db);
    await insertRecords("target-cat-1", [
      "2026-11-30T23:59:00Z",
      "2026-12-01T08:00:00Z",
      "2026-12-25T00:00:00Z",
    ]);
    await db.insert(cleaningRecords).values({
      catId: "cat-1",
      cleaningTargetId: "target-cat-1",
      performedAt: new Date("2026-12-01T20:00:00Z"),
    });

    const { data } = await execute(
      `{ cleaningTarget(catId: "cat-1", id: "target-cat-1") {
        calendar(from: "2026-12-01", to: "2026-12-24") { date count }
      } }`,
    );

    expect(data.cleaningTarget.calendar).toEqual([
      { date: "2026-12-01", count: 2 },
    ]);
  });
});

describe("掃除の記録の書き込み", () => {
  const FIELDS = "id cleaningTargetId performedDate performedTime memo";
  const create = (input: Record<string, unknown>) =>
    execute(
      `mutation ($input: CreateCleaningRecordInput!) {
        saved: createCleaningRecord(catId: "cat-1", input: $input) { record { ${FIELDS} } }
      }`,
      { input },
    );
  const createNow = (catId: string, cleaningTargetId: string) =>
    execute(
      `mutation ($catId: ID!, $cleaningTargetId: ID!) {
        saved: createCleaningRecordNow(catId: $catId, cleaningTargetId: $cleaningTargetId) {
          record { ${FIELDS} }
        }
      }`,
      { catId, cleaningTargetId },
    );

  beforeEach(async () => {
    await insertTargets(db);
  });

  it("追加すると、画面のフォームから保存したときと同じ値になり、来ている通知を完了にする", async () => {
    await db.insert(notifications).values({
      id: "due",
      kind: "cleaning_due",
      catId: "cat-1",
      referenceId: "target-cat-1",
      dedupeKey: "due",
      title: "猫砂の掃除",
      body: "",
      url: "/",
      dueAt: new Date("2026-12-24T00:00:00Z"),
    });

    const { data, errors } = await create(RECORD_INPUT);

    expect(errors).toBe(undefined);
    const { record } = data.saved;
    expect(record).toEqual({
      ...RECORD_INPUT,
      id: expect.any(String),
      memo: "砂を交換",
    });
    expect(await db.select().from(notifications)).toMatchObject([
      { id: "due", status: "done" },
    ]);

    const formId = await createCleaningRecord(
      "cat-1",
      "target-cat-1",
      cleaningRecordFormSchema.parse(RECORD_INPUT),
      userActor(user),
      TEST_D1,
    );
    const contentOf = async (id: string) => {
      const [{ id: _id, createdAt: _c, updatedAt: _u, ...content }] = await db
        .select()
        .from(cleaningRecords)
        .where(eq(cleaningRecords.id, id));
      return content;
    };
    expect(await contentOf(record.id)).toEqual(await contentOf(formId ?? ""));
  });

  it("「今すぐ掃除した」は、日本時間の今の日時で記録する", async () => {
    const { data, errors } = await createNow("cat-1", "target-cat-1");

    expect(errors).toBe(undefined);
    expect(data.saved.record).toEqual({
      id: expect.any(String),
      cleaningTargetId: "target-cat-1",
      performedDate: "2026-12-24",
      performedTime: "19:00",
      memo: null,
    });
    expect(errorCodeOf(await createNow("other", "target-other"))).toBe(
      "NOT_FOUND",
    );
    expect(errorCodeOf(await createNow("memorial", "target-memorial"))).toBe(
      "FORBIDDEN",
    );
  });

  it("別の猫の掃除対象・無効な掃除対象には、記録を追加できない", async () => {
    await db
      .insert(cleaningTargets)
      .values({ ...TARGET, id: "inactive", catId: "cat-1", isActive: false });

    for (const cleaningTargetId of ["target-other", "inactive", "none"]) {
      for (const { errors } of [
        await create({ ...RECORD_INPUT, cleaningTargetId }),
        await createNow("cat-1", cleaningTargetId),
      ]) {
        expect(errors?.[0].extensions).toEqual({
          code: "BAD_USER_INPUT",
          fieldErrors: {
            cleaningTargetId: ["掃除対象が見つかりませんでした"],
          },
        });
      }
    }
    expect(await db.select().from(cleaningRecords)).toEqual([]);
  });

  it("入力のエラーは、画面と同じ文言を項目ごとに返す", async () => {
    const { errors } = await create({
      ...RECORD_INPUT,
      performedDate: "2026-02-30",
    });

    expect(errors?.[0].extensions).toEqual({
      code: "BAD_USER_INPUT",
      fieldErrors: { performedDate: ["実施日の形式が正しくありません"] },
    });
  });
});
