// @vitest-environment node
import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createPoopRecord } from "@/application/poop-records/mutations";
import { poopRecords, type User } from "@/db/schema";
import { createTestDb, TEST_D1, type TestDb } from "@/db/testing/testDb";
import { poopRecordFormSchema } from "@/domain/poop-records/schema";
import { testCatRecordGraphql } from "@/features/graphql/testing/catRecord";
import { executeGraphql } from "@/features/graphql/testing/executeGraphql";
import { insertHouseholds } from "@/features/graphql/testing/fixtures";
import { userActor } from "@/features/shared/recordActor";

vi.mock("@/db/client", () => import("@/db/testing/testDb"));

let db: TestDb;
let user: User;

beforeEach(async () => {
  ({ db } = await createTestDb());
  ({ user } = await insertHouseholds(db));
});

const INPUT = {
  occurredDate: "2026-12-24",
  occurredTime: "07:05",
  consistency: "SOFT",
  amount: "  少なめ  ",
  color: "茶色",
  hasBlood: true,
  appetiteNote: "ふつう",
  energyNote: "元気",
  memo: "朝いちばん",
};

const FIELDS = `
  id occurredDate occurredTime consistency amount color hasBlood hasForeignObject
  appetiteNote energyNote memo
`;
const CREATE = `mutation ($input: CreatePoopRecordInput!) {
  createPoopRecord(catId: "cat-1", input: $input) {
    record { ${FIELDS} contributions { contributors { kind userName } } }
  }
}`;
const UPDATE = `mutation ($id: ID!, $input: UpdatePoopRecordInput!) {
  updatePoopRecord(catId: "cat-1", id: $id, input: $input) { record { ${FIELDS} } }
}`;

testCatRecordGraphql({
  name: "PoopRecord",
  table: poopRecords,
  values: (occurredAt) => ({ occurredAt, consistency: "normal" as const }),
  createInput: INPUT,
  updateInput: { memo: "x" },
  hasMedia: true,
});

const contentOf = async (id: string) => {
  const [{ id: _id, createdAt: _c, updatedAt: _u, ...content }] = await db
    .select()
    .from(poopRecords)
    .where(eq(poopRecords.id, id));
  return content;
};

describe("うんちの記録の書き込み", () => {
  it("追加すると、画面のフォームから保存したときと同じ値になる", async () => {
    const { data, errors } = await executeGraphql(user, CREATE, {
      input: INPUT,
    });

    expect(errors).toBe(undefined);
    const { record } = data.createPoopRecord;
    expect(record).toEqual({
      ...INPUT,
      id: expect.any(String),
      amount: "少なめ",
      hasForeignObject: false,
      contributions: {
        contributors: [{ kind: "USER", userName: "ユーザー1" }],
      },
    });

    const formId = await createPoopRecord(
      "cat-1",
      poopRecordFormSchema.parse({
        ...INPUT,
        consistency: "soft",
        hasBlood: "on",
        hasForeignObject: null,
      }),
      userActor(user),
      TEST_D1,
    );
    expect(await contentOf(record.id)).toEqual(await contentOf(formId ?? ""));
  });

  it("編集では、指定した項目だけを変え、null にした項目を空にする", async () => {
    const created = await executeGraphql(user, CREATE, { input: INPUT });
    const { contributions: _, ...record } =
      created.data.createPoopRecord.record;

    const changed = await executeGraphql(user, UPDATE, {
      id: record.id,
      input: { consistency: "LIQUID", hasBlood: false, color: null },
    });

    expect(changed.data.updatePoopRecord.record).toEqual({
      ...record,
      consistency: "LIQUID",
      hasBlood: false,
      color: null,
    });
  });

  it("入力のエラーは、画面と同じ文言を項目ごとに返し、保存しない", async () => {
    const created = await executeGraphql(user, CREATE, {
      input: { ...INPUT, occurredDate: "2026-02-30", amount: "あ".repeat(51) },
    });

    expect(created.errors?.[0].extensions).toEqual({
      code: "BAD_USER_INPUT",
      fieldErrors: {
        occurredDate: ["記録日の形式が正しくありません"],
        amount: ["量は50文字以内で入力してください"],
      },
    });
    expect(await db.select().from(poopRecords)).toEqual([]);
  });
});

it("グラフは、期間内の記録を古い順に、猫ごとに返す。削除した記録は含まない", async () => {
  await db.insert(poopRecords).values(
    [
      { id: "before", catId: "cat-1", at: "2026-10-31T23:59:00Z" },
      { id: "last", catId: "cat-1", at: "2026-11-02T23:59:00Z" },
      { id: "first", catId: "cat-1", at: "2026-11-01T00:00:00Z" },
      { id: "after", catId: "cat-1", at: "2026-11-03T00:00:00Z" },
      { id: "memorial", catId: "memorial", at: "2026-11-01T12:00:00Z" },
      { id: "deleted", catId: "cat-1", at: "2026-11-01T12:00:00Z" },
    ].map(({ id, catId, at }) => ({
      id,
      catId,
      occurredAt: new Date(at),
      consistency: "hard" as const,
      deletedAt: id === "deleted" ? new Date() : null,
    })),
  );

  const { data, errors } = await executeGraphql(
    user,
    `{ cats { id poopChart(from: "2026-11-01", to: "2026-11-02") {
      recordId date time consistency
    } } }`,
  );

  expect(errors).toBe(undefined);
  const chartOf = (catId: string) =>
    data.cats.find(({ id }: { id: string }) => id === catId).poopChart;
  expect(chartOf("cat-1")).toEqual([
    {
      recordId: "first",
      date: "2026-11-01",
      time: "00:00",
      consistency: "HARD",
    },
    {
      recordId: "last",
      date: "2026-11-02",
      time: "23:59",
      consistency: "HARD",
    },
  ]);
  expect(
    chartOf("memorial").map(({ recordId }: { recordId: string }) => recordId),
  ).toEqual(["memorial"]);
});
