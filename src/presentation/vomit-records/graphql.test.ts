// @vitest-environment node
import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createVomitRecord } from "@/application/vomit-records/mutations";
import { type User, vomitRecords } from "@/db/schema";
import { createTestDb, TEST_D1, type TestDb } from "@/db/testing/testDb";
import { vomitRecordFormSchema } from "@/domain/vomit-records/schema";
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
  amount: "  少なめ  ",
  color: "黄色",
  hasForeignObject: true,
  appetiteNote: "ふつう",
  energyNote: "元気",
  memo: "毛玉あり",
};

const FIELDS = `
  id occurredDate occurredTime amount color hasBlood hasForeignObject
  appetiteNote energyNote memo
`;
const CREATE = `mutation ($input: CreateVomitRecordInput!) {
  createVomitRecord(catId: "cat-1", input: $input) { record { ${FIELDS} } }
}`;
const UPDATE = `mutation ($id: ID!, $input: UpdateVomitRecordInput!) {
  updateVomitRecord(catId: "cat-1", id: $id, input: $input) { record { ${FIELDS} } }
}`;

testCatRecordGraphql({
  name: "VomitRecord",
  table: vomitRecords,
  values: (occurredAt) => ({ occurredAt }),
  createInput: INPUT,
  updateInput: { memo: "x" },
  hasMedia: true,
});

const contentOf = async (id: string) => {
  const [{ id: _id, createdAt: _c, updatedAt: _u, ...content }] = await db
    .select()
    .from(vomitRecords)
    .where(eq(vomitRecords.id, id));
  return content;
};

describe("嘔吐の記録の書き込み", () => {
  it("追加すると、画面のフォームから保存したときと同じ値になる", async () => {
    const { data, errors } = await executeGraphql(user, CREATE, {
      input: INPUT,
    });

    expect(errors).toBe(undefined);
    const { record } = data.createVomitRecord;
    expect(record).toEqual({
      ...INPUT,
      id: expect.any(String),
      amount: "少なめ",
      hasBlood: false,
    });

    const formId = await createVomitRecord(
      "cat-1",
      vomitRecordFormSchema.parse({
        ...INPUT,
        hasBlood: null,
        hasForeignObject: "on",
      }),
      userActor(user),
      TEST_D1,
    );
    expect(await contentOf(record.id)).toEqual(await contentOf(formId ?? ""));
  });

  it("編集では、指定した項目だけを変え、null にした項目を空にする", async () => {
    const created = await executeGraphql(user, CREATE, { input: INPUT });
    const { record } = created.data.createVomitRecord;

    const changed = await executeGraphql(user, UPDATE, {
      id: record.id,
      input: { occurredTime: "08:00", hasForeignObject: false, memo: null },
    });

    expect(changed.data.updateVomitRecord.record).toEqual({
      ...record,
      occurredTime: "08:00",
      hasForeignObject: false,
      memo: null,
    });
  });

  it("入力のエラーは、画面と同じ文言を項目ごとに返し、保存しない", async () => {
    const created = await executeGraphql(user, CREATE, {
      input: { ...INPUT, occurredTime: "25:00", memo: "あ".repeat(501) },
    });

    expect(created.errors?.[0].extensions).toEqual({
      code: "BAD_USER_INPUT",
      fieldErrors: {
        occurredTime: ["記録時刻の形式が正しくありません"],
        memo: ["備考は500文字以内で入力してください"],
      },
    });
    expect(await db.select().from(vomitRecords)).toEqual([]);
  });
});
