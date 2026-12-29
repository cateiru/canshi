// @vitest-environment node
import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createBrushingRecord } from "@/application/brushing-records/mutations";
import { brushingRecords, type User } from "@/db/schema";
import { createTestDb, TEST_D1, type TestDb } from "@/db/testing/testDb";
import { brushingRecordFormSchema } from "@/domain/brushing-records/schema";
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
  durationMinutes: 15,
  shedAmount: "MORE",
  hasMats: true,
  memo: "  おなか側  ",
};
const FIELDS = `
  id performedDate performedTime durationMinutes shedAmount hasMats
  hasSkinIssue memo
`;
const create = (input: Record<string, unknown>) =>
  executeGraphql(
    user,
    `mutation ($input: CreateBrushingRecordInput!) {
      createBrushingRecord(catId: "cat-1", input: $input) { record { ${FIELDS} } }
    }`,
    { input },
  );

testCatRecordGraphql({
  name: "BrushingRecord",
  table: brushingRecords,
  values: (performedAt) => ({ performedAt }),
  createInput: INPUT,
  updateInput: { memo: "x" },
});

const contentOf = async (id: string) => {
  const [{ id: _id, createdAt: _c, updatedAt: _u, ...content }] = await db
    .select()
    .from(brushingRecords)
    .where(eq(brushingRecords.id, id));
  return content;
};

describe("ブラッシングの記録の書き込み", () => {
  it("追加すると、画面のフォームから保存したときと同じ値になる", async () => {
    const { data, errors } = await create(INPUT);

    expect(errors).toBe(undefined);
    const { record } = data.createBrushingRecord;
    expect(record).toEqual({
      ...INPUT,
      id: expect.any(String),
      hasSkinIssue: false,
      memo: "おなか側",
    });
    const formId = await createBrushingRecord(
      "cat-1",
      brushingRecordFormSchema.parse({
        ...INPUT,
        durationMinutes: "15",
        shedAmount: "more",
        hasMats: "on",
        hasSkinIssue: null,
      }),
      userActor(user),
      TEST_D1,
    );
    expect(await contentOf(record.id)).toEqual(await contentOf(formId ?? ""));
  });

  it("編集では、指定した項目だけを変え、null にした項目を空にする", async () => {
    const { record } = (await create(INPUT)).data.createBrushingRecord;

    const { data } = await executeGraphql(
      user,
      `mutation ($id: ID!, $input: UpdateBrushingRecordInput!) {
        updateBrushingRecord(catId: "cat-1", id: $id, input: $input) { record { ${FIELDS} } }
      }`,
      {
        id: record.id,
        input: { durationMinutes: null, shedAmount: null, hasMats: false },
      },
    );

    expect(data.updateBrushingRecord.record).toEqual({
      ...record,
      durationMinutes: null,
      shedAmount: null,
      hasMats: false,
    });
  });

  it("入力のエラーは、画面と同じ文言を項目ごとに返し、保存しない", async () => {
    const { errors } = await create({
      ...INPUT,
      performedTime: "25:00",
      durationMinutes: 601,
    });

    expect(errors?.[0].extensions).toEqual({
      code: "BAD_USER_INPUT",
      fieldErrors: {
        performedTime: ["実施時刻の形式が正しくありません"],
        durationMinutes: ["時間は600分以内で入力してください"],
      },
    });
    expect(await db.select().from(brushingRecords)).toEqual([]);
  });
});
