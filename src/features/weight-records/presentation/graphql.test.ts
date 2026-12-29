// @vitest-environment node
import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createWeightRecord } from "@/application/weight-records/mutations";
import { chunkRowsForInsert } from "@/db/batch";
import { type User, weightRecords } from "@/db/schema";
import { createTestDb, TEST_D1, type TestDb } from "@/db/testing/testDb";
import { weightRecordFormSchema } from "@/domain/weight-records/schema";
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

const AUTO = {
  occurredDate: "2026-12-24",
  occurredTime: "07:05",
  inputMethod: "AUTO",
  combinedWeightKg: 60.5,
  humanWeightKg: 56,
  bcs: 3,
  memo: "  朝ごはんの前  ",
};
const DIRECT = {
  occurredDate: "2026-12-24",
  occurredTime: "07:05",
  inputMethod: "DIRECT",
  catWeightKg: 4.2,
};

const FIELDS = `
  id occurredDate occurredTime inputMethod catWeightKg combinedWeightKg
  humanWeightKg bcs memo
`;
const create = (input: Record<string, unknown>) =>
  executeGraphql(
    user,
    `mutation ($input: CreateWeightRecordInput!) {
      createWeightRecord(catId: "cat-1", input: $input) { record { ${FIELDS} } }
    }`,
    { input },
  );
const update = async (id: string, input: Record<string, unknown>) =>
  executeGraphql(
    user,
    `mutation ($id: ID!, $input: UpdateWeightRecordInput!) {
      updateWeightRecord(catId: "cat-1", id: $id, input: $input) { record { ${FIELDS} } }
    }`,
    { id, input },
  );

testCatRecordGraphql({
  name: "WeightRecord",
  table: weightRecords,
  values: (occurredAt) => ({
    occurredAt,
    inputMethod: "direct" as const,
    catWeightKg: 4,
  }),
  createInput: DIRECT,
  updateInput: { memo: "x" },
});

const contentOf = async (id: string) => {
  const [{ id: _id, createdAt: _c, updatedAt: _u, ...content }] = await db
    .select()
    .from(weightRecords)
    .where(eq(weightRecords.id, id));
  return content;
};

describe("体重の記録の書き込み", () => {
  it("人間の体重との差を、画面のフォームから保存したときと同じ値で保存する", async () => {
    const { data, errors } = await create(AUTO);

    expect(errors).toBe(undefined);
    const { record } = data.createWeightRecord;
    expect(record).toEqual({
      ...AUTO,
      id: expect.any(String),
      catWeightKg: 4.5,
      memo: "朝ごはんの前",
    });

    const formId = await createWeightRecord(
      "cat-1",
      weightRecordFormSchema.parse({
        ...AUTO,
        inputMethod: "auto",
        combinedWeightKg: "60.5",
        humanWeightKg: "56",
        catWeightKg: null,
        bcs: "3",
      }),
      userActor(user),
      TEST_D1,
    );
    expect(await contentOf(record.id)).toEqual(await contentOf(formId ?? ""));
  });

  it("編集では、指定した項目だけを変える。人間の体重を変えると、ねこの体重も変わる", async () => {
    const { record } = (await create(AUTO)).data.createWeightRecord;

    const { data } = await update(record.id, { humanWeightKg: 55, bcs: null });

    expect(data.updateWeightRecord.record).toEqual({
      ...record,
      humanWeightKg: 55,
      catWeightKg: 5.5,
      bcs: null,
    });
  });

  it("編集でねこの体重だけを指定すると、その値で記録し、人間の体重を空にする", async () => {
    const { record } = (await create(AUTO)).data.createWeightRecord;

    const { data } = await update(record.id, { catWeightKg: 4.8 });

    expect(data.updateWeightRecord.record).toEqual({
      ...record,
      inputMethod: "DIRECT",
      catWeightKg: 4.8,
      combinedWeightKg: null,
      humanWeightKg: null,
    });
  });

  it("入力のエラーは、画面と同じ文言を項目ごとに返し、保存しない", async () => {
    const errorsOf = async (input: Record<string, unknown>) =>
      (await create(input)).errors?.[0].extensions;

    expect(await errorsOf({ ...AUTO, humanWeightKg: 61 })).toEqual({
      code: "BAD_USER_INPUT",
      fieldErrors: {
        combinedWeightKg: [
          "人間を含んだ体重は人間だけの体重より大きい値にしてください",
        ],
      },
    });
    expect(
      (await errorsOf({ ...DIRECT, catWeightKg: null }))?.fieldErrors,
    ).toEqual({ catWeightKg: ["ねこの体重を入力してください"] });
    expect((await errorsOf({ ...DIRECT, bcs: 6 }))?.fieldErrors).toEqual({
      bcs: ["BCSは1〜5から選択してください"],
    });
    expect(await db.select().from(weightRecords)).toEqual([]);
  });
});

it("グラフは、一覧の件数の上限によらず、期間内の記録をすべて古い順に返す", async () => {
  const days = Array.from({ length: 150 }, (_, index) => index);
  const dayAt = (index: number) =>
    new Date(Date.UTC(2026, 5, 1 + index, 8, 30));
  const records = days.map((index) => ({
    id: `record-${index}`,
    catId: "cat-1",
    occurredAt: dayAt(index),
    inputMethod: "direct" as const,
    catWeightKg: 4 + index / 100,
    deletedAt: index === 1 ? new Date() : null,
  }));
  for (const rows of chunkRowsForInsert(records, weightRecords)) {
    await db.insert(weightRecords).values(rows);
  }
  const chart = async (args: string) => {
    const { data, errors } = await executeGraphql(
      user,
      `{ cat(id: "cat-1") { weightChart${args} { recordId date time catWeightKg } } }`,
    );
    expect(errors).toBe(undefined);
    return data.cat.weightChart;
  };

  expect(
    (await chart("")).map(({ recordId }: { recordId: string }) => recordId),
  ).toEqual(
    days.filter((index) => index !== 1).map((index) => `record-${index}`),
  );
  expect(await chart(`(from: "2026-06-02", to: "2026-06-03")`)).toEqual([
    {
      recordId: "record-2",
      date: "2026-06-03",
      time: "08:30",
      catWeightKg: 4.02,
    },
  ]);
});
