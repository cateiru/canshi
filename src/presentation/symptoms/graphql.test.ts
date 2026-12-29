// @vitest-environment node
import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createSymptom } from "@/application/symptoms/mutations";
import {
  hospitalVisits,
  notifications,
  symptoms,
  type User,
} from "@/db/schema";
import { createTestDb, TEST_D1, type TestDb } from "@/db/testing/testDb";
import { symptomFormSchema } from "@/domain/symptoms/schema";
import { listSymptomStatusChanges } from "@/infrastructure/symptoms/queries";
import { userActor } from "@/shared/recordActor";
import { testCatRecordGraphql } from "@/testing/graphql/catRecord";
import { executeGraphql } from "@/testing/graphql/executeGraphql";
import { insertHouseholds } from "@/testing/graphql/fixtures";

vi.mock("@/db/client", () => import("@/db/testing/testDb"));

let db: TestDb;
let user: User;

beforeEach(async () => {
  ({ db } = await createTestDb());
  ({ user } = await insertHouseholds(db));
  await db.insert(hospitalVisits).values(
    ["cat-1", "memorial", "other"].map((catId) => ({
      id: `visit-${catId}`,
      catId,
      visitedAt: new Date("2026-11-01T10:00:00Z"),
      reason: "せき",
    })),
  );
});

const INPUT = {
  symptomType: "  せき  ",
  onsetDate: "2026-12-24",
  onsetTime: "07:05",
  status: "ONGOING",
  frequencyOrSeverity: "1日3回",
  appetiteNote: "ふつう",
  energyNote: "元気",
  hospitalVisitId: "visit-cat-1",
  memo: "夜に多い",
};

const FIELDS = `
  id symptomType onsetDate onsetTime status frequencyOrSeverity appetiteNote
  energyNote hospitalVisitId memo
`;
const create = (input: Record<string, unknown>) =>
  executeGraphql(
    user,
    `mutation ($input: CreateSymptomInput!) {
      createSymptom(catId: "cat-1", input: $input) { record { ${FIELDS} } }
    }`,
    { input },
  );
const update = (id: string, input: Record<string, unknown>) =>
  executeGraphql(
    user,
    `mutation ($id: ID!, $input: UpdateSymptomInput!) {
      updateSymptom(catId: "cat-1", id: $id, input: $input) { record { ${FIELDS} } }
    }`,
    { id, input },
  );

testCatRecordGraphql({
  name: "Symptom",
  table: symptoms,
  values: (onsetAt) => ({
    onsetAt,
    symptomType: "くしゃみ",
    status: "ongoing" as const,
  }),
  createInput: { ...INPUT, hospitalVisitId: null },
  updateInput: { memo: "x" },
  hasMedia: true,
});

const contentOf = async (id: string) => {
  const [{ id: _id, createdAt: _c, updatedAt: _u, ...content }] = await db
    .select()
    .from(symptoms)
    .where(eq(symptoms.id, id));
  return content;
};

describe("症状の記録の書き込み", () => {
  it("追加すると、画面のフォームから保存したときと同じ値になる", async () => {
    const { data, errors } = await create(INPUT);

    expect(errors).toBe(undefined);
    const { record } = data.createSymptom;
    expect(record).toEqual({
      ...INPUT,
      id: expect.any(String),
      symptomType: "せき",
    });

    const byForm = await createSymptom(
      "cat-1",
      symptomFormSchema.parse({ ...INPUT, status: "ongoing" }),
      userActor(user),
      TEST_D1,
    );
    expect(await contentOf(record.id)).toEqual(
      await contentOf("id" in byForm ? byForm.id : ""),
    );
  });

  it("編集では、指定した項目だけを変え、null にした紐付けを外す", async () => {
    const { record } = (await create(INPUT)).data.createSymptom;

    const { data } = await update(record.id, {
      status: "IMPROVING",
      hospitalVisitId: null,
    });

    expect(data.updateSymptom.record).toEqual({
      ...record,
      status: "IMPROVING",
      hospitalVisitId: null,
    });
  });

  it("解消にすると、未対応の確認の通知を完了にする", async () => {
    const { record } = (await create(INPUT)).data.createSymptom;
    await db.insert(notifications).values({
      id: "ask",
      kind: "symptom_ongoing",
      catId: "cat-1",
      referenceId: record.id,
      dedupeKey: "ask",
      title: "せきは続いていますか？",
      body: "",
      url: "/",
      dueAt: new Date("2026-12-24T09:00:00Z"),
    });

    await update(record.id, { status: "RESOLVED" });

    expect(await db.select().from(notifications)).toMatchObject([
      { id: "ask", status: "done" },
    ]);
  });

  it("状態を変えたときだけ、状態の変化を残す", async () => {
    const { record } = (await create(INPUT)).data.createSymptom;
    await update(record.id, { memo: "昼にも出た" });
    await update(record.id, { status: "IMPROVING" });
    await update(record.id, { status: "IMPROVING", memo: "落ち着いた" });
    await update(record.id, { status: "RESOLVED" });

    const changes = await listSymptomStatusChanges(["cat-1"], TEST_D1);

    expect(changes.get(record.id)).toMatchObject([
      { status: "ongoing", isInitial: true },
      { status: "improving", isInitial: false },
      { status: "resolved", isInitial: false },
    ]);
  });

  it("別の猫の通院の記録とは紐付けず、入力の項目のエラーにする", async () => {
    const { record } = (await create(INPUT)).data.createSymptom;
    const expected = {
      code: "BAD_USER_INPUT",
      fieldErrors: {
        hospitalVisitId: ["関連する通院記録が見つかりませんでした"],
      },
    };

    for (const hospitalVisitId of ["visit-other", "visit-memorial", "none"]) {
      const results = [
        await create({ ...INPUT, hospitalVisitId }),
        await update(record.id, { hospitalVisitId }),
      ];
      for (const result of results) {
        expect(result.errors?.[0].extensions).toEqual(expected);
      }
    }
    expect(await db.select().from(symptoms)).toHaveLength(1);
  });

  it("入力のエラーは、画面と同じ文言を項目ごとに返す", async () => {
    const result = await create({
      ...INPUT,
      symptomType: " ",
      onsetDate: "2026-02-30",
    });

    expect(result.errors?.[0].extensions).toEqual({
      code: "BAD_USER_INPUT",
      fieldErrors: {
        symptomType: ["症状の種類を入力してください"],
        onsetDate: ["発症日の形式が正しくありません"],
      },
    });
  });
});
