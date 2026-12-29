// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { resolveSymptomNotification } from "@/application/notifications/mutations";
import {
  hospitalVisits,
  notifications,
  type RecordActor,
  recordChangeLogs,
  type SymptomStatus,
  symptoms,
} from "@/db/schema";
import { createTestDb, TEST_D1, type TestDb } from "@/db/testing/testDb";
import type { SymptomContent } from "@/domain/entity/symptom";
import { createCatRepository } from "@/infrastructure/cats/catRepository";
import { insertHouseholds } from "@/testing/graphql/fixtures";
import { listSymptomStatusChanges, symptomStatusChangesQuery } from "./queries";
import { createSymptomRepository } from "./symptomRepository";

vi.mock("@/db/client", () => import("@/db/testing/testDb"));

const actor: RecordActor = {
  userId: "user-1",
  mcpClientId: null,
  apiTokenId: null,
};
const ONSET_AT = new Date("2026-12-01T09:00:00Z");

let db: TestDb;

beforeEach(async () => {
  // 履歴の日時（`unixepoch()`）も、進めた時刻になる
  vi.useFakeTimers({ toFake: ["Date"] });
  ({ db } = await createTestDb());
  await insertHouseholds(db);
});

afterEach(() => {
  vi.useRealTimers();
});

const content = (
  status: SymptomStatus,
  values: Partial<SymptomContent> = {},
): SymptomContent => ({
  symptomType: "涙目",
  onsetAt: ONSET_AT,
  frequencyOrSeverity: null,
  appetiteNote: null,
  energyNote: null,
  status,
  hospitalVisitId: null,
  memo: null,
  ...values,
});

async function add(at: string, status: SymptomStatus, catId = "cat-1") {
  vi.setSystemTime(at);
  const id = await createSymptomRepository(TEST_D1).add(
    catId,
    content(status),
    actor,
  );
  if (id == null) throw new Error("追加できなかった");
  return id;
}

function update(
  at: string,
  id: string,
  status: SymptomStatus,
  values?: Partial<SymptomContent>,
) {
  vi.setSystemTime(at);
  return createSymptomRepository(TEST_D1).update(
    "cat-1",
    id,
    content(status, values),
    actor,
  );
}

/** 状態を残し始める前からある症状。履歴には状態がない */
async function insertOldSymptom(status: SymptomStatus) {
  await db.insert(symptoms).values({
    id: "old",
    catId: "cat-1",
    ...content(status),
  });
  await db.insert(recordChangeLogs).values({
    recordType: "symptom",
    recordId: "old",
    action: "create",
    userId: "user-1",
  });
}

const listChanges = (catIds: string[] = ["cat-1"]) =>
  listSymptomStatusChanges(catIds, TEST_D1);

describe("listSymptomStatusChanges", () => {
  it("継続中 → 改善 → 解消と変えると、それぞれの日時を古い順に読める", async () => {
    const id = await add("2026-12-01T10:00:00Z", "ongoing");
    await update("2026-12-04T11:00:00Z", id, "improving");
    await update("2026-12-07T12:00:00Z", id, "resolved");

    expect(await listChanges()).toEqual(
      new Map([
        [
          id,
          [
            {
              status: "ongoing",
              isInitial: true,
              changedAt: new Date("2026-12-01T10:00:00Z"),
            },
            {
              status: "improving",
              isInitial: false,
              changedAt: new Date("2026-12-04T11:00:00Z"),
            },
            {
              status: "resolved",
              isInitial: false,
              changedAt: new Date("2026-12-07T12:00:00Z"),
            },
          ],
        ],
      ]),
    );
  });

  it("状態を変えない編集では増えない", async () => {
    const id = await add("2026-12-01T10:00:00Z", "ongoing");
    await update("2026-12-02T10:00:00Z", id, "ongoing", { memo: "右目だけ" });

    expect((await listChanges()).get(id)).toHaveLength(1);
    // 編集した人の履歴は、これまでどおり残す
    expect(await db.select().from(recordChangeLogs)).toHaveLength(2);
  });

  it("同じ秒に変えて戻しても、保存した順に読む", async () => {
    const at = "2026-12-01T10:00:00Z";
    const id = await add(at, "ongoing");
    await update(at, id, "resolved");
    await update(at, id, "ongoing");

    expect((await listChanges()).get(id)?.map(({ status }) => status)).toEqual([
      "ongoing",
      "resolved",
      "ongoing",
    ]);
  });

  it("通知から解消にしても残り、もう一度答えても増えない", async () => {
    const id = await add("2026-12-01T10:00:00Z", "improving");
    await db.insert(notifications).values({
      id: "ask",
      kind: "symptom_ongoing",
      catId: "cat-1",
      referenceId: id,
      dedupeKey: "ask",
      title: "涙目は解消しましたか？",
      body: "",
      url: "/",
      dueAt: ONSET_AT,
    });

    vi.setSystemTime("2026-12-08T10:00:00Z");
    await resolveSymptomNotification("user-1", "ask", TEST_D1);
    await resolveSymptomNotification("user-1", "ask", TEST_D1);

    expect((await listChanges()).get(id)).toEqual([
      expect.objectContaining({ status: "improving", isInitial: true }),
      {
        status: "resolved",
        isInitial: false,
        changedAt: new Date("2026-12-08T10:00:00Z"),
      },
    ]);
  });

  it("保存が断られたときは残さない", async () => {
    await db.insert(hospitalVisits).values({
      id: "deleted-visit",
      catId: "cat-1",
      visitedAt: ONSET_AT,
      reason: "目の検査",
      deletedAt: ONSET_AT,
    });
    const id = await add("2026-12-01T10:00:00Z", "ongoing");

    expect(
      await update("2026-12-02T10:00:00Z", id, "resolved", {
        hospitalVisitId: "deleted-visit",
      }),
    ).toBe(false);

    expect((await listChanges()).get(id)).toHaveLength(1);
  });

  it("残し始める前からある症状は、状態を変えるまでキーを含めず、変えた後はその変化だけを返す", async () => {
    await insertOldSymptom("ongoing");
    await update("2026-12-02T10:00:00Z", "old", "ongoing", { memo: "右目" });
    expect(await listChanges()).toEqual(new Map());

    await update("2026-12-05T10:00:00Z", "old", "resolved");

    expect((await listChanges()).get("old")).toEqual([
      {
        status: "resolved",
        isInitial: false,
        changedAt: new Date("2026-12-05T10:00:00Z"),
      },
    ]);
  });

  it("指定した猫の、削除していない症状だけを返す", async () => {
    const at = "2026-12-01T10:00:00Z";
    const kept = await add(at, "ongoing");
    const deleted = await add(at, "ongoing");
    const other = await add(at, "ongoing", "other");
    await createSymptomRepository(TEST_D1).remove("cat-1", deleted, actor);

    expect([...(await listChanges()).keys()]).toEqual([kept]);
    expect([...(await listChanges(["cat-1", "other"])).keys()]).toEqual([
      kept,
      other,
    ]);
  });

  it("猫を削除すると、状態の変化も消える", async () => {
    await add("2026-12-01T10:00:00Z", "ongoing");

    await createCatRepository(TEST_D1).removeForUser("user-1", "cat-1");

    expect(await db.select().from(recordChangeLogs)).toEqual([]);
  });
});

describe("symptomStatusChangesQuery", () => {
  it("ほかの読み取りと 1 回の batch で読め、猫ごとにまとめられる", async () => {
    const id = await add("2026-12-01T10:00:00Z", "ongoing");

    // 列の名前が重なっていると、テスト用の DB が失敗させる
    const [rows] = await db.batch([symptomStatusChangesQuery(db, ["cat-1"])]);

    expect(rows).toMatchObject([
      { catId: "cat-1", symptomId: id, status: "ongoing", action: "create" },
    ]);
  });
});
