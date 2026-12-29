// @vitest-environment node
import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createMemoRecord } from "@/application/memo-records/mutations";
import {
  cats,
  memoLabels,
  memoRecordLabels,
  memoRecords,
  type User,
} from "@/db/schema";
import { createTestDb, TEST_D1, type TestDb } from "@/db/testing/testDb";
import { memoRecordFormSchema } from "@/domain/memo-records/schema";
import { testCatRecordGraphql } from "@/features/graphql/testing/catRecord";
import {
  errorCodeOf,
  executeGraphql,
} from "@/features/graphql/testing/executeGraphql";
import { insertHouseholds } from "@/features/graphql/testing/fixtures";
import { userActor } from "@/features/shared/recordActor";

vi.mock("@/db/client", () => import("@/db/testing/testDb"));

const INPUT = {
  recordedDate: "2026-12-24",
  recordedTime: "07:05",
  content: "  爪とぎを新しくした  ",
};

testCatRecordGraphql({
  name: "MemoRecord",
  table: memoRecords,
  values: (recordedAt) => ({ recordedAt, content: "メモ" }),
  createInput: { ...INPUT, labels: [{ name: "買いもの" }] },
  updateInput: { content: "x" },
  hasMedia: true,
});

let db: TestDb;
let queries: string[];
let user: User;

beforeEach(async () => {
  ({ db, queries } = await createTestDb());
  ({ user } = await insertHouseholds(db));
});

const execute = (query: string, variables: Record<string, unknown> = {}) =>
  executeGraphql(user, query, variables);

/** 作った順に並ぶラベル */
const insertLabels = (householdId: string, ...ids: string[]) =>
  db.insert(memoLabels).values(
    ids.map((id, index) => ({
      id,
      householdId,
      name: `${id}の名前`,
      createdAt: new Date(Date.UTC(2026, 0, 1 + index)),
    })),
  );

const labelNames = async () =>
  (await db.select().from(memoLabels)).map(({ name }) => name).sort();

describe("メモの書き込み", () => {
  const FIELDS =
    "id recordedDate recordedTime content labels { id name memoCount }";
  const create = (input: Record<string, unknown>) =>
    execute(
      `mutation ($input: CreateMemoRecordInput!) {
        saved: createMemoRecord(catId: "cat-1", input: $input) { record { ${FIELDS} } }
      }`,
      { input },
    );
  const update = (id: string, input: Record<string, unknown>) =>
    execute(
      `mutation ($id: ID!, $input: UpdateMemoRecordInput!) {
        saved: updateMemoRecord(catId: "cat-1", id: $id, input: $input) { record { ${FIELDS} } }
      }`,
      { id, input },
    );

  it("画面のフォームから保存したときと同じ値になり、家にないラベルは作って付ける", async () => {
    await insertLabels("house-1", "toy", "food");
    const labels = [
      { id: "toy", name: "開いた後に変わった名前" },
      { name: " foodの名前 " },
      { name: "買いもの" },
      // 画面を開いた後に削除されたラベル・別の家のラベル
      { id: "deleted", name: "消えた" },
    ];

    const { data, errors } = await create({ ...INPUT, labels });

    expect(errors).toBe(undefined);
    const { record } = data.saved;
    expect(record).toMatchObject({
      recordedDate: "2026-12-24",
      recordedTime: "07:05",
      content: "爪とぎを新しくした",
    });
    expect(record.labels.slice(0, 2)).toEqual([
      { id: "toy", name: "toyの名前", memoCount: 1 },
      { id: "food", name: "foodの名前", memoCount: 1 },
    ]);
    expect(await labelNames()).toEqual(
      ["foodの名前", "toyの名前", "消えた", "買いもの"].sort(),
    );

    const byForm = await createMemoRecord(
      { id: "cat-1", householdId: "house-1" },
      memoRecordFormSchema.parse({
        ...INPUT,
        hasDate: "on",
        labels: labels.map(({ id = null, name }) => ({ id, name })),
      }),
      userActor(user),
      TEST_D1,
    );
    const contentOf = async (id: string) => {
      const [{ id: _id, createdAt: _c, updatedAt: _u, ...content }] = await db
        .select()
        .from(memoRecords)
        .where(eq(memoRecords.id, id));
      const rows = await db
        .select()
        .from(memoRecordLabels)
        .where(eq(memoRecordLabels.memoRecordId, id));
      return {
        ...content,
        labelIds: rows.map(({ memoLabelId }) => memoLabelId).sort(),
      };
    };
    expect(await contentOf(record.id)).toEqual(
      await contentOf("id" in byForm ? byForm.id : ""),
    );
  });

  it("日付・時刻を省略すると、日付を残さないメモになる", async () => {
    const { data } = await create({ content: "メモ" });

    expect(data.saved.record).toEqual({
      id: expect.any(String),
      recordedDate: null,
      recordedTime: null,
      content: "メモ",
      labels: [],
    });
  });

  it("編集では、指定した項目だけを変える。日付は残すか・残さないかを変えられ、ラベルは付け直す", async () => {
    await insertLabels("house-1", "toy", "food");
    const { record } = (
      await create({ ...INPUT, labels: [{ id: "toy", name: "toyの名前" }] })
    ).data.saved;
    const edit = async (input: Record<string, unknown>) =>
      (await update(record.id, input)).data.saved.record;

    expect(await edit({ content: "変えた" })).toEqual({
      ...record,
      content: "変えた",
    });
    expect(await edit({ recordedTime: "21:30" })).toMatchObject({
      recordedDate: "2026-12-24",
      recordedTime: "21:30",
    });
    expect(await edit({ recordedDate: null })).toMatchObject({
      recordedDate: null,
      recordedTime: null,
      content: "変えた",
    });
    expect(
      await edit({ recordedDate: "2026-12-01", recordedTime: "08:00" }),
    ).toMatchObject({ recordedDate: "2026-12-01", recordedTime: "08:00" });
    expect(
      (await edit({ labels: [{ id: "food", name: "foodの名前" }] })).labels,
    ).toEqual([{ id: "food", name: "foodの名前", memoCount: 1 }]);
    expect((await edit({ labels: null })).labels).toEqual([]);
  });

  it("入力のエラーは、画面と同じ文言を項目ごとに返す", async () => {
    const errorsOf = async (input: Record<string, unknown>) =>
      (await create({ ...INPUT, ...input })).errors?.[0].extensions.fieldErrors;

    expect(await errorsOf({ content: " " })).toEqual({
      content: ["メモを入力してください"],
    });
    expect(await errorsOf({ recordedTime: null })).toEqual({
      recordedTime: ["時刻の形式が正しくありません"],
    });
    expect(await errorsOf({ recordedDate: null })).toEqual({
      recordedDate: ["日付の形式が正しくありません"],
    });
    expect(await errorsOf({ labels: [{ name: " " }] })).toEqual({
      "labels.0.name": ["ラベルの名前を入力してください"],
    });
    expect(
      await errorsOf({
        labels: Array.from({ length: 21 }, (_, i) => ({ name: `${i}` })),
      }),
    ).toEqual({ labels: ["ラベルは20個まで付けられます"] });
    expect(await db.select().from(memoRecords)).toEqual([]);
  });
});

describe("メモの一覧", () => {
  const LIST = `query ($first: Int, $after: String, $labelId: ID) {
    cat(id: "cat-1") {
      usedMemoLabels { id }
      memoRecords(first: $first, after: $after, labelId: $labelId) {
        totalCount
        pageInfo { hasNextPage endCursor }
        edges { node { id labels { id } } }
      }
    }
  }`;
  const idsOf = (list: { edges: { node: { id: string } }[] }) =>
    list.edges.map(({ node }) => node.id);

  beforeEach(async () => {
    await insertLabels("house-1", "toy", "food", "unused");
    // 日付を残さない a は、作成した日時（日本時間の 12-03 01:00）の位置に並ぶ
    const undated = new Date("2026-12-02T16:00:00Z");
    await db.insert(memoRecords).values([
      { id: "a", catId: "cat-1", content: "a", createdAt: undated },
      {
        id: "b",
        catId: "cat-1",
        content: "b",
        recordedAt: new Date("2026-12-03T00:30:00Z"),
      },
      {
        id: "c",
        catId: "cat-1",
        content: "c",
        recordedAt: new Date("2026-12-03T01:30:00Z"),
      },
      {
        id: "deleted",
        catId: "cat-1",
        content: "x",
        createdAt: undated,
        deletedAt: new Date(),
      },
    ]);
    await db.insert(memoRecordLabels).values([
      { memoRecordId: "a", memoLabelId: "food" },
      { memoRecordId: "c", memoLabelId: "food" },
      { memoRecordId: "c", memoLabelId: "toy" },
      { memoRecordId: "deleted", memoLabelId: "unused" },
    ]);
  });

  it("日付を残さないメモは作成した日時の位置に並び、カーソルで続きを読める", async () => {
    const first = (await execute(LIST, { first: 2 })).data.cat;
    expect(first.memoRecords.totalCount).toBe(3);
    expect(idsOf(first.memoRecords)).toEqual(["c", "a"]);
    expect(first.memoRecords.edges[0].node.labels).toEqual([
      { id: "toy" },
      { id: "food" },
    ]);
    expect(first.usedMemoLabels).toEqual([{ id: "toy" }, { id: "food" }]);

    const next = await execute(LIST, {
      first: 2,
      after: first.memoRecords.pageInfo.endCursor,
    });
    expect(idsOf(next.data.cat.memoRecords)).toEqual(["b"]);
    expect(next.data.cat.memoRecords.pageInfo.hasNextPage).toBe(false);
  });

  it("ラベルで絞り込める", async () => {
    const filter = async (labelId: string) =>
      (await execute(LIST, { first: 1, labelId })).data.cat.memoRecords;

    const byFood = await filter("food");
    expect(byFood.totalCount).toBe(2);
    expect(idsOf(byFood)).toEqual(["c"]);
    expect(byFood.pageInfo.hasNextPage).toBe(true);
    expect((await filter("none")).totalCount).toBe(0);
  });
});

describe("メモのラベル", () => {
  const save = (name: string, variables: Record<string, unknown>) =>
    execute(
      name === "create"
        ? `mutation ($input: CreateMemoLabelInput!) {
            saved: createMemoLabel(input: $input) { memoLabel { id name memoCount } }
          }`
        : `mutation ($id: ID!, $input: UpdateMemoLabelInput!) {
            saved: updateMemoLabel(id: $id, input: $input) { memoLabel { id name memoCount } }
          }`,
      variables,
    );
  const create = (name: string, householdId = "house-1") =>
    save("create", { input: { householdId, name } });
  const update = (id: string, input: { name?: string }) =>
    save("update", { id, input });
  const remove = (id: string) =>
    execute("mutation ($id: ID!) { deleteMemoLabel(id: $id) }", { id });

  it("家にラベルを追加し、名前を変え、削除できる", async () => {
    await insertLabels("house-1", "toy");

    const { data } = await create(" 病院 ");
    const { memoLabel } = data.saved;
    expect(memoLabel).toEqual({
      id: expect.any(String),
      name: "病院",
      memoCount: 0,
    });
    const { data: updated } = await update(memoLabel.id, { name: "通院" });
    expect(updated.saved.memoLabel).toEqual({ ...memoLabel, name: "通院" });
    expect((await update(memoLabel.id, {})).data).toEqual(updated);
    const list = await execute(
      '{ household(id: "house-1") { memoLabels { name } } }',
    );
    expect(list.data.household.memoLabels).toEqual([
      { name: "toyの名前" },
      { name: "通院" },
    ]);

    expect((await remove(memoLabel.id)).data).toEqual({
      deleteMemoLabel: memoLabel.id,
    });
    expect(await labelNames()).toEqual(["toyの名前"]);
  });

  it("入力のエラーは、画面と同じ文言を返す", async () => {
    await insertLabels("house-1", "toy", "food");
    const nameErrors = async (result: ReturnType<typeof create>) =>
      (await result).errors?.[0].extensions.fieldErrors;

    expect(await nameErrors(create(" "))).toEqual({
      name: ["ラベルの名前を入力してください"],
    });
    for (const result of [
      create("toyの名前"),
      update("food", { name: "toyの名前" }),
    ]) {
      expect(await nameErrors(result)).toEqual({
        name: ["同じ名前のラベルがあります"],
      });
    }
  });

  it("メモに付いているラベルは削除できない。削除したメモは数えない", async () => {
    await insertLabels("house-1", "toy", "food");
    await db.insert(memoRecords).values([
      { id: "a", catId: "cat-1", content: "a" },
      { id: "b", catId: "cat-1", content: "b", deletedAt: new Date() },
    ]);
    await db.insert(memoRecordLabels).values([
      { memoRecordId: "a", memoLabelId: "toy" },
      { memoRecordId: "b", memoLabelId: "food" },
    ]);

    const result = await remove("toy");

    expect(errorCodeOf(result)).toBe("CONFLICT");
    expect(result.errors?.[0].message).toBe(
      "このラベルはメモに付いているため削除できません。先にメモからラベルを外してください",
    );
    const { data } = await execute(
      '{ household(id: "house-1") { memoLabels { id memoCount } } }',
    );
    expect(data.household.memoLabels).toEqual([
      { id: "toy", memoCount: 1 },
      { id: "food", memoCount: 0 },
    ]);
  });

  it("別の家・別の家のラベルは、存在しないものと同じ応答にする", async () => {
    await insertLabels("house-2", "other");

    expect((await create("x", "house-2")).errors?.[0].message).toBe(
      (await create("x", "none")).errors?.[0].message,
    );
    for (const [other, none] of [
      [await update("other", { name: "x" }), await update("none", {})],
      [await remove("other"), await remove("none")],
    ]) {
      expect(errorCodeOf(other)).toBe("NOT_FOUND");
      expect(other.errors?.[0].message).toBe(none.errors?.[0].message);
    }
    expect(await labelNames()).toEqual(["otherの名前"]);
  });

  it("家・猫・メモが増えても、D1 への往復は増えない", async () => {
    const LIST = `{ households { memoLabels { memoCount } } cats {
      usedMemoLabels { memoCount }
      memoRecords { totalCount edges { node { labels { memoCount } } } }
    } }`;
    await insertLabels("house-1", "toy");
    const insertMemo = async (id: string, catId: string) => {
      await db.insert(memoRecords).values({ id, catId, content: id });
      await db
        .insert(memoRecordLabels)
        .values({ memoRecordId: id, memoLabelId: "toy" });
    };
    await insertMemo("a", "cat-1");
    queries.length = 0;
    const { errors } = await execute(LIST);
    const queryCount = queries.length;

    expect(errors).toBe(undefined);
    await db.insert(cats).values({
      id: "cat-2",
      name: "みけ",
      sex: "female",
      householdId: "house-1",
    });
    await insertMemo("b", "cat-1");
    await insertMemo("c", "cat-2");
    queries.length = 0;
    await execute(LIST);
    expect(queries).toHaveLength(queryCount);
  });
});
