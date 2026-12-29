// @vitest-environment node
import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createShampooRecord } from "@/application/shampoo-records/mutations";
import { shampooRecords, type User } from "@/db/schema";
import { createTestDb, TEST_D1, type TestDb } from "@/db/testing/testDb";
import { shampooRecordFormSchema } from "@/domain/shampoo-records/schema";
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
  performedDate: "2026-12-24",
  performedTime: "20:15",
  memo: "  おとなしかった  ",
};
const FIELDS = "id performedDate performedTime memo";
const create = (input: Record<string, unknown>) =>
  executeGraphql(
    user,
    `mutation ($input: CreateShampooRecordInput!) {
      createShampooRecord(catId: "cat-1", input: $input) { record { ${FIELDS} } }
    }`,
    { input },
  );

testCatRecordGraphql({
  name: "ShampooRecord",
  table: shampooRecords,
  values: (performedAt) => ({ performedAt }),
  createInput: INPUT,
  updateInput: { memo: "x" },
});

const contentOf = async (id: string) => {
  const [{ id: _id, createdAt: _c, updatedAt: _u, ...content }] = await db
    .select()
    .from(shampooRecords)
    .where(eq(shampooRecords.id, id));
  return content;
};

describe("シャンプーの記録の書き込み", () => {
  it("追加すると、画面のフォームから保存したときと同じ値になる", async () => {
    const { data, errors } = await create(INPUT);

    expect(errors).toBe(undefined);
    const { record } = data.createShampooRecord;
    expect(record).toEqual({
      ...INPUT,
      id: expect.any(String),
      memo: "おとなしかった",
    });
    const formId = await createShampooRecord(
      "cat-1",
      shampooRecordFormSchema.parse(INPUT),
      userActor(user),
      TEST_D1,
    );
    expect(await contentOf(record.id)).toEqual(await contentOf(formId ?? ""));
  });

  it("編集では、指定した項目だけを変え、null にした項目を空にする", async () => {
    const { record } = (await create(INPUT)).data.createShampooRecord;

    const { data } = await executeGraphql(
      user,
      `mutation ($id: ID!, $input: UpdateShampooRecordInput!) {
        updateShampooRecord(catId: "cat-1", id: $id, input: $input) { record { ${FIELDS} } }
      }`,
      { id: record.id, input: { performedDate: "2026-12-23", memo: null } },
    );

    expect(data.updateShampooRecord.record).toEqual({
      ...record,
      performedDate: "2026-12-23",
      memo: null,
    });
  });

  it("入力のエラーは、画面と同じ文言を項目ごとに返し、保存しない", async () => {
    const { errors } = await create({
      performedDate: "2026-02-30",
      performedTime: "25:00",
      memo: "あ".repeat(501),
    });

    expect(errors?.[0].extensions).toEqual({
      code: "BAD_USER_INPUT",
      fieldErrors: {
        performedDate: ["実施日の形式が正しくありません"],
        performedTime: ["実施時刻の形式が正しくありません"],
        memo: ["備考は500文字以内で入力してください"],
      },
    });
    expect(await db.select().from(shampooRecords)).toEqual([]);
  });
});
