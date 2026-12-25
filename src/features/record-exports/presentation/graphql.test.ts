// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  householdMembers,
  households,
  type NewRecordExport,
  recordExports,
  type User,
} from "@/db/schema";
import { createTestDb, type TestDb } from "@/db/testing/testDb";
import {
  errorCodeOf,
  executeGraphql,
} from "@/features/graphql/testing/executeGraphql";
import { insertHouseholds } from "@/features/graphql/testing/fixtures";
import { createFakeBucket } from "@/features/media/testing/fakeBucket";
import { RECORD_EXPORT_RUNNING_ERROR } from "../application/mutations";
import { RECORD_EXPORT_START_ERROR } from "./messages";

vi.mock("@/db/client", () => import("@/db/testing/testDb"));
// 応答の後に実行する処理。実行したかだけを確かめる
const { after } = vi.hoisted(() => ({ after: vi.fn() }));
vi.mock("next/server", () => ({ after }));

let db: TestDb;
let queries: string[];
let user: User;
let r2: ReturnType<typeof createFakeBucket>;
const create = vi.fn(async (_options: unknown) => ({}));

beforeEach(async () => {
  ({ db, queries } = await createTestDb());
  ({ user } = await insertHouseholds(db));
  r2 = createFakeBucket();
  after.mockReset();
  create.mockReset();
  create.mockResolvedValue({});
});

const execute = (query: string, variables: Record<string, unknown>, env = {}) =>
  executeGraphql(user, query, variables, {
    env: {
      MEDIA_BUCKET: r2.bucket,
      RECORD_EXPORT_WORKFLOW: { create } as never,
      ...env,
    },
  });

const FIELDS = `id recordTypes includeMedia status failureReason sizeBytes
  downloadUrl requestedByName requestedAt finishedAt`;
const list = async (id = "house-1") =>
  (
    await execute(
      `query ($id: ID!) { household(id: $id) { recordExports { ${FIELDS} } } }`,
      { id },
    )
  ).data.household.recordExports;
const request = (input: object = {}, env = {}) =>
  execute(
    `mutation ($input: RequestRecordExportInput!) {
      requestRecordExport(input: $input) { recordExport { ${FIELDS} } }
    }`,
    { input: { householdId: "house-1", recordTypes: ["POOP"], ...input } },
    env,
  );
const remove = (id: string, householdId = "house-1") =>
  execute(
    `mutation ($householdId: ID!, $id: ID!) {
      deleteRecordExport(householdId: $householdId, id: $id)
    }`,
    { householdId, id },
  );

const HOUR = 60 * 60 * 1000;
async function insert(id: string, values: Partial<NewRecordExport> = {}) {
  await db.insert(recordExports).values({
    id,
    householdId: "house-1",
    requestedByUserId: "family",
    recordTypes: ["medication", "hospitalVisit"],
    status: "completed",
    objectKey: `record_exports/${id}.zip`,
    sizeBytes: 5_000_000_000,
    createdAt: new Date("2026-12-20T00:00:00Z"),
    finishedAt: new Date("2026-12-20T00:01:00Z"),
    ...values,
  });
}

describe("記録の出力を読む", () => {
  it("家の出力を新しい順に返す。32 ビットに収まらない大きさも返す", async () => {
    await insert("old");
    await insert("failed", {
      status: "failed",
      failureReason: "too_large",
      objectKey: null,
      sizeBytes: null,
      createdAt: new Date("2026-12-21T00:00:00Z"),
    });
    await insert("others", {
      householdId: "house-2",
      requestedByUserId: "user-2",
    });

    expect(await list()).toEqual([
      expect.objectContaining({
        id: "failed",
        status: "FAILED",
        failureReason: "TOO_LARGE",
        sizeBytes: null,
        downloadUrl: null,
      }),
      {
        id: "old",
        recordTypes: ["MEDICATION", "HOSPITAL_VISIT"],
        includeMedia: false,
        status: "COMPLETED",
        failureReason: null,
        sizeBytes: 5_000_000_000,
        downloadUrl: "/api/households/house-1/record-exports/old/download",
        requestedByName: "家族",
        requestedAt: "2026-12-20T00:00:00.000Z",
        finishedAt: "2026-12-20T00:01:00.000Z",
      },
    ]);
  });

  it("処理中のまま止まったものは、画面と同じく失敗として返す", async () => {
    const pending = { status: "pending", objectKey: null, sizeBytes: null };
    await insert("stale", {
      ...pending,
      status: "processing",
      createdAt: new Date(Date.now() - 2 * HOUR),
    });
    expect(await list()).toMatchObject([
      { status: "FAILED", failureReason: "ERROR" },
    ]);
    await db.delete(recordExports);
    await insert("running", {
      ...pending,
      status: "pending",
      createdAt: new Date(),
    });
    expect(await list()).toMatchObject([
      { status: "RUNNING", failureReason: null, downloadUrl: null },
    ]);
  });

  it("いくつかの家を並べて読んでも、出力は 1 回で読み、家ごとに 50 件までにする", async () => {
    await db.insert(households).values({ id: "house-3", name: "家3" });
    await db
      .insert(householdMembers)
      .values({ householdId: "house-3", userId: "user-1", role: "owner" });
    for (let index = 0; index < 51; index++) {
      await insert(`export-${index}`, {
        createdAt: new Date(Date.UTC(2026, 11, 1, index)),
      });
    }
    await insert("third", { householdId: "house-3" });

    queries.length = 0;
    const { data } = await execute(
      "{ households { id recordExports { id } } }",
      {},
    );
    const ids = Object.fromEntries(
      data.households.map(
        (household: { id: string; recordExports: { id: string }[] }) => [
          household.id,
          household.recordExports.map(({ id }) => id),
        ],
      ),
    );
    expect(ids["house-1"]).toHaveLength(50);
    expect(ids["house-1"][0]).toBe("export-50");
    expect(ids["house-1"].at(-1)).toBe("export-1");
    expect(ids["house-3"]).toEqual(["third"]);
    expect(
      queries.filter((query) => query.includes("record_exports")),
    ).toHaveLength(1);
  });

  it("100 を超える家に所属していても、D1 のバインドパラメーターの上限内で読む", async () => {
    for (let index = 0; index < 100; index++) {
      const householdId = `many-${index}`;
      await db
        .insert(households)
        .values({ id: householdId, name: householdId });
      await db
        .insert(householdMembers)
        .values({ householdId, userId: "user-1", role: "owner" });
      await insert(`export-${index}`, { householdId });
    }

    const { data } = await execute(
      "{ households { recordExports { id } } }",
      {},
    );
    expect(
      data.households.flatMap(
        (household: { recordExports: unknown[] }) => household.recordExports,
      ),
    ).toHaveLength(100);
  });
});

describe("記録の出力を依頼する", () => {
  it("画面のフォームと同じ値で依頼し、バッチを起動する", async () => {
    const { data } = await request({
      recordTypes: ["HOSPITAL_VISIT", "POOP", "POOP"],
      includeMedia: true,
    });
    const { recordExport } = data.requestRecordExport;
    expect(recordExport).toMatchObject({
      recordTypes: ["POOP", "HOSPITAL_VISIT"],
      includeMedia: true,
      status: "RUNNING",
      requestedByName: "ユーザー1",
    });
    expect(create).toHaveBeenCalledWith({
      id: recordExport.id,
      params: { recordExportId: recordExport.id },
    });
    expect(after).not.toHaveBeenCalled();
  });

  it("バッチを使えない環境では、応答の後に処理する", async () => {
    const { data } = await request({}, { RECORD_EXPORT_WORKFLOW: undefined });
    expect(data.requestRecordExport.recordExport.status).toBe("RUNNING");
    expect(after).toHaveBeenCalledOnce();
  });

  it("バッチを起動できなければ、失敗にして、画面と同じ文言で返す", async () => {
    const consoleError = vi.spyOn(console, "error").mockReturnValue(undefined);
    create.mockRejectedValue(new Error("Workflow のエラー"));
    const { errors } = await request();
    expect(errors?.[0]).toMatchObject({
      message: RECORD_EXPORT_START_ERROR,
      extensions: { code: "INTERNAL_SERVER_ERROR" },
    });
    expect(await list()).toMatchObject([{ status: "FAILED" }]);
    consoleError.mockRestore();
  });

  it("記録を選んでいなければ、画面と同じ文言で返す", async () => {
    const { errors } = await request({ recordTypes: [] });
    expect(errors?.[0].extensions).toMatchObject({
      code: "BAD_USER_INPUT",
      fieldErrors: { recordTypes: ["出力する記録を 1 つ以上選んでください"] },
    });
  });

  it("処理中の出力があるとき・短い時間に集中したときは断る", async () => {
    await request();
    const conflict = await request();
    expect(errorCodeOf(conflict)).toBe("CONFLICT");
    expect(conflict.errors?.[0].message).toBe(RECORD_EXPORT_RUNNING_ERROR);

    const limited = await request(
      {},
      { ACTION_RATE_LIMITER: { limit: async () => ({ success: false }) } },
    );
    expect(errorCodeOf(limited)).toBe("RATE_LIMITED");
    expect(create).toHaveBeenCalledOnce();
  });

  it("所属していない家は、存在しない家と同じエラーにする", async () => {
    const [others, missing] = [
      await request({ householdId: "house-2" }),
      await request({ householdId: "missing" }),
    ];
    expect(errorCodeOf(others)).toBe("NOT_FOUND");
    expect(others.errors?.[0].message).toBe(missing.errors?.[0].message);
    expect(create).not.toHaveBeenCalled();
  });
});

describe("記録の出力を削除する", () => {
  it("家のメンバーが依頼したものも削除でき、zip も消す", async () => {
    await insert("export");
    r2.keys.add("record_exports/export.zip");
    expect((await remove("export")).data.deleteRecordExport).toBe("export");
    expect(await list()).toEqual([]);
    expect([...r2.keys]).toEqual([]);
  });

  it("処理中のものは削除できない。ほかの家のものは、存在しないものと同じエラーにする", async () => {
    await insert("running", { status: "processing", createdAt: new Date() });
    await insert("others", {
      householdId: "house-2",
      requestedByUserId: "user-2",
    });
    expect(errorCodeOf(await remove("running"))).toBe("CONFLICT");
    for (const [id, householdId] of [
      ["others", "house-1"],
      ["others", "house-2"],
      ["missing", "house-1"],
    ]) {
      expect(errorCodeOf(await remove(id, householdId))).toBe("NOT_FOUND");
    }
    expect(await db.select().from(recordExports)).toHaveLength(2);
  });
});
