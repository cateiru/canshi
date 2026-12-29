// @vitest-environment node
import { eq } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createMedication } from "@/application/medications/mutations";
import {
  cats,
  medicationDoses,
  medications,
  recordChangeLogs,
  symptoms,
  type User,
} from "@/db/schema";
import { createTestDb, TEST_D1, type TestDb } from "@/db/testing/testDb";
import { medicationFormSchema } from "@/domain/medications/schema";
import { testCatRecordGraphql } from "@/features/graphql/testing/catRecord";
import {
  errorCodeOf,
  executeGraphql,
} from "@/features/graphql/testing/executeGraphql";
import { insertHouseholds } from "@/features/graphql/testing/fixtures";
import { userActor } from "@/features/shared/recordActor";

vi.mock("@/db/client", () => import("@/db/testing/testDb"));

let db: TestDb;
let queries: string[];
let user: User;

const INPUT = {
  name: "  せき止め  ",
  doseAmount: "1錠",
  dosesPerDay: 2,
  startDate: "2026-12-20",
  endDate: "2026-12-31",
  symptomId: "symptom-cat-1",
};
const MEDICATION = {
  name: "せき止め",
  doseAmount: "1錠",
  dosesPerDay: 2,
  startDate: "2026-12-01",
};

describe("服薬予定", () => {
  testCatRecordGraphql({
    name: "Medication",
    table: medications,
    values: () => MEDICATION,
    createInput: { ...INPUT, symptomId: null },
    updateInput: { doseAmount: "2錠" },
    hasMedia: true,
    hasCatList: false,
  });
});

describe("投薬実績", () => {
  testCatRecordGraphql({
    name: "MedicationDose",
    table: medicationDoses,
    prepare: (testDb) =>
      testDb.insert(medications).values(
        ["cat-1", "memorial", "other"].map((catId) => ({
          ...MEDICATION,
          id: `medication-${catId}`,
          catId,
        })),
      ),
    values: (occurredAt, catId) => ({
      occurredAt,
      medicationId: `medication-${catId}`,
      wasAdministered: true,
    }),
    createInput: {
      medicationId: "medication-cat-1",
      occurredDate: "2026-12-24",
      occurredTime: "07:05",
    },
    updateInput: { memo: "x" },
    hasCatList: false,
  });
});

describe("服薬の GraphQL", () => {
  beforeEach(async () => {
    vi.useFakeTimers({
      now: new Date("2026-12-24T01:00:00Z"),
      toFake: ["Date"],
    });
    ({ db, queries } = await createTestDb());
    ({ user } = await insertHouseholds(db));
    await db.insert(symptoms).values(
      ["cat-1", "other"].map((catId) => ({
        id: `symptom-${catId}`,
        catId,
        onsetAt: new Date("2026-11-01T10:00:00Z"),
        symptomType: "せき",
        status: "ongoing" as const,
      })),
    );
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  const execute = (query: string, variables?: Record<string, unknown>) =>
    executeGraphql(user, query, variables);
  const FIELDS = `
    id name doseAmount dosesPerDay startDate endDate archivedDate isEnded isInHistory
    symptomId symptom { symptomType } hospitalVisitId
  `;
  const create = (input: Record<string, unknown>) =>
    execute(
      `mutation ($input: CreateMedicationInput!) {
        createMedication(catId: "cat-1", input: $input) { record { ${FIELDS} } }
      }`,
      { input },
    );
  const update = (id: string, input: Record<string, unknown>) =>
    execute(
      `mutation ($id: ID!, $input: UpdateMedicationInput!) {
        updateMedication(catId: "cat-1", id: $id, input: $input) { record { ${FIELDS} } }
      }`,
      { id, input },
    );
  const contentOf = async (id: string) => {
    const [{ id: _id, createdAt: _c, updatedAt: _u, ...content }] = await db
      .select()
      .from(medications)
      .where(eq(medications.id, id));
    return content;
  };

  it("追加すると、画面のフォームから保存したときと同じ値になる", async () => {
    const { data, errors } = await create(INPUT);

    expect(errors).toBe(undefined);
    const { record } = data.createMedication;
    expect(record).toEqual({
      ...INPUT,
      id: expect.any(String),
      name: "せき止め",
      archivedDate: null,
      isEnded: false,
      isInHistory: false,
      symptom: { symptomType: "せき" },
      hospitalVisitId: null,
    });

    const byForm = await createMedication(
      "cat-1",
      medicationFormSchema.parse({ ...INPUT, dosesPerDay: "2" }),
      userActor(user),
      TEST_D1,
    );
    expect(await contentOf(record.id)).toEqual(
      await contentOf("id" in byForm ? byForm.id : ""),
    );
  });

  it("編集では、指定した項目だけを変え、null にした項目を空にする", async () => {
    const { record } = (await create(INPUT)).data.createMedication;

    const { data } = await update(record.id, {
      dosesPerDay: 3,
      endDate: null,
      symptomId: null,
    });

    expect(data.updateMedication.record).toEqual({
      ...record,
      dosesPerDay: 3,
      endDate: null,
      symptomId: null,
      symptom: null,
    });
  });

  it("入力のエラーは、画面と同じ文言を項目ごとに返す", async () => {
    const errorsOf = async (input: Record<string, unknown>) =>
      (await create({ ...INPUT, ...input })).errors?.[0].extensions.fieldErrors;

    expect(await errorsOf({ endDate: "2026-12-19", dosesPerDay: 0 })).toEqual({
      dosesPerDay: ["1日あたりの回数は1以上で入力してください"],
      endDate: ["終了予定日は服用開始日以降にしてください"],
    });
    expect(await errorsOf({ symptomId: "symptom-other" })).toEqual({
      symptomId: ["関連する症状・通院記録が見つかりませんでした"],
    });
    expect(await errorsOf({ hospitalVisitId: "none" })).toEqual({
      hospitalVisitId: ["関連する症状・通院記録が見つかりませんでした"],
    });
    expect(await db.select().from(medications)).toEqual([]);
  });

  /** 猫の服薬予定と服薬歴を、名前の並びで読む */
  async function readLists() {
    const { data } = await execute(
      `{ cat(id: "cat-1") {
        current: medications { name }
        history: medications(isInHistory: true) { name }
      } }`,
    );
    const names = (list: { name: string }[]) => list.map(({ name }) => name);
    return {
      current: names(data.cat.current),
      history: names(data.cat.history),
    };
  }

  it("一覧は、終了予定日を過ぎたもの・手動で移したものを服薬歴に分ける", async () => {
    await db.insert(medications).values(
      [
        { name: "続ける", startDate: "2026-12-01" },
        { name: "きょうまで", startDate: "2026-12-10", endDate: "2026-12-24" },
        { name: "きのうまで", endDate: "2026-12-23" },
        { name: "やめた", archivedAt: new Date("2026-12-10T09:00:00Z") },
        { name: "削除した", deletedAt: new Date() },
      ].map((values) => ({ ...MEDICATION, catId: "cat-1", ...values })),
    );

    expect(await readLists()).toEqual({
      current: ["きょうまで", "続ける"],
      history: ["きのうまで", "やめた"],
    });
  });

  it("手動で服薬歴に移し、服薬予定に戻せる。もうその状態なら何もしない", async () => {
    const { record } = (await create(INPUT)).data.createMedication;
    const change = async (name: "archive" | "restore") => {
      const { data, errors } = await execute(
        `mutation ($id: ID!) {
          saved: ${name}Medication(catId: "cat-1", id: $id) {
            record { archivedDate isInHistory }
          }
        }`,
        { id: record.id },
      );
      expect(errors).toBe(undefined);
      return data.saved.record;
    };

    expect(await change("archive")).toEqual({
      archivedDate: "2026-12-24",
      isInHistory: true,
    });
    expect(await readLists()).toEqual({ current: [], history: ["せき止め"] });
    await change("archive");
    expect(await change("restore")).toEqual({
      archivedDate: null,
      isInHistory: false,
    });
    const logs = await db.select().from(recordChangeLogs);
    expect(logs.map(({ action }) => action)).toEqual([
      "create",
      "update",
      "update",
    ]);
  });

  it("別の家の猫・別の猫・メモリーへ移した猫の服薬予定は、服薬歴に移せない", async () => {
    await db.insert(medications).values(
      ["other", "memorial"].map((catId) => ({
        ...MEDICATION,
        id: `medication-${catId}`,
        catId,
      })),
    );
    const codeOf = async (catId: string, id: string) =>
      errorCodeOf(
        await execute(
          `mutation ($catId: ID!, $id: ID!) {
            archiveMedication(catId: $catId, id: $id) { record { id } }
          }`,
          { catId, id },
        ),
      );

    expect(await codeOf("other", "medication-other")).toBe("NOT_FOUND");
    expect(await codeOf("cat-1", "medication-other")).toBe("NOT_FOUND");
    expect(await codeOf("memorial", "medication-memorial")).toBe("FORBIDDEN");
  });

  it("投薬実績を、服薬予定ごとに新しい順で読む。服薬予定が増えても D1 への往復は増えない", async () => {
    const insertMedication = async (id: string, catId = "cat-1") => {
      await db.insert(medications).values({ ...MEDICATION, id, catId });
      await db.insert(medicationDoses).values(
        [1, 2, 3].map((day) => ({
          id: `${id}-${day}`,
          catId,
          medicationId: id,
          occurredAt: new Date(Date.UTC(2026, 11, day, 8)),
          wasAdministered: day !== 2,
        })),
      );
    };
    const LIST = `{ cats { medications {
      id
      doses(first: 2) {
        totalCount
        pageInfo { hasNextPage }
        edges { node { id occurredDate occurredTime wasAdministered } }
      }
    } } }`;
    await insertMedication("a");
    queries.length = 0;
    const { data, errors } = await execute(LIST);
    const queryCount = queries.length;

    expect(errors).toBe(undefined);
    expect(data.cats[0].medications).toEqual([
      {
        id: "a",
        doses: {
          totalCount: 3,
          pageInfo: { hasNextPage: true },
          edges: [
            {
              node: {
                id: "a-3",
                occurredDate: "2026-12-03",
                occurredTime: "08:00",
                wasAdministered: true,
              },
            },
            { node: expect.objectContaining({ wasAdministered: false }) },
          ],
        },
      },
    ]);

    await db.insert(cats).values({
      id: "cat-2",
      name: "みけ",
      sex: "female",
      householdId: "house-1",
    });
    await insertMedication("b");
    await insertMedication("c", "cat-2");
    queries.length = 0;
    await execute(LIST);
    expect(queries).toHaveLength(queryCount);
  });

  it("別の猫の服薬予定には、投薬実績を追加できない", async () => {
    await db
      .insert(medications)
      .values({ ...MEDICATION, id: "medication-other", catId: "other" });

    for (const medicationId of ["medication-other", "none"]) {
      const result = await execute(
        `mutation ($medicationId: ID!) {
          createMedicationDose(catId: "cat-1", input: {
            medicationId: $medicationId, occurredDate: "2026-12-24", occurredTime: "07:05"
          }) { record { id } }
        }`,
        { medicationId },
      );
      expect(result.errors?.[0].extensions).toEqual({
        code: "BAD_USER_INPUT",
        fieldErrors: { medicationId: ["服薬予定が見つかりませんでした"] },
      });
    }
    expect(await db.select().from(medicationDoses)).toEqual([]);
  });
});
