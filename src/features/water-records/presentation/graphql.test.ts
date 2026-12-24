// @vitest-environment node
import { asc, eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/sql-js";
import { migrate } from "drizzle-orm/sql-js/migrator";
import initSqlJs from "sql.js";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { getDb } from "@/db/client";
import {
  cats,
  householdMembers,
  households,
  recordChangeLogs,
  type User,
  users,
  waterRecords,
} from "@/db/schema";
import { executeGraphql } from "@/features/graphql/testing/executeGraphql";
import { userActor } from "@/features/shared/recordActor";
import { createWaterRecord } from "../application/mutations";
import { waterRecordFormSchema } from "../domain/schema";

let db: ReturnType<typeof getDb>;
let queries: string[];
vi.mock("@/db/client", () => ({
  getDb: () => db,
}));

let user: User;

beforeEach(async () => {
  const SQL = await initSqlJs();
  queries = [];
  const base = drizzle(new SQL.Database(), {
    logger: { logQuery: (query) => queries.push(query) },
  });
  await migrate(base, { migrationsFolder: "./drizzle" });
  // sql.js のドライバーには batch がないため、順に実行する
  db = Object.assign(base, {
    batch: async (statements: PromiseLike<unknown>[]) => {
      const results: unknown[] = [];
      for (const statement of statements) {
        results.push(await statement);
      }
      return results;
    },
  }) as unknown as ReturnType<typeof getDb>;

  [user] = await db
    .insert(users)
    .values([
      { id: "user-1", name: "ユーザー1", email: "user-1@example.com" },
      { id: "user-2", name: "ユーザー2", email: "user-2@example.com" },
    ])
    .returning();
  await db.insert(households).values([
    { id: "house-1", name: "家1" },
    { id: "house-2", name: "ほかの人の家" },
  ]);
  await db.insert(householdMembers).values([
    { householdId: "house-1", userId: "user-1", role: "owner" },
    { householdId: "house-2", userId: "user-2", role: "owner" },
  ]);
  await db.insert(cats).values([
    { id: "cat-1", name: "たま", sex: "female", householdId: "house-1" },
    {
      id: "memorial",
      name: "しろ",
      sex: "male",
      householdId: "house-1",
      memorialDate: "2026-12-01",
    },
    { id: "other", name: "くろ", sex: "male", householdId: "house-2" },
  ]);
  await db.insert(waterRecords).values(
    ["cat-1", "memorial", "other"].map((catId) => ({
      id: `record-${catId}`,
      catId,
      occurredAt: new Date("2026-11-01T08:30:00Z"),
      measurementMethod: "scale" as const,
      suppliedAmountMl: 200,
      remainingAmountMl: 50,
      estimatedIntakeMl: 150,
      hasSpill: true,
      memo: "ふだんの器",
    })),
  );
});

const INPUT = {
  occurredDate: "2026-12-24",
  occurredTime: "07:05",
  measurementMethod: "MEASURING_CUP",
  suppliedAmountMl: 120,
  remainingAmountMl: 20.5,
  wasWaterChanged: true,
  subjectiveAmount: "LESS",
  memo: "  台所の器  ",
};

/** `INPUT` と同じ内容で、画面のフォームが送る値（FormData の文字列） */
const INPUT_AS_FORM = {
  ...INPUT,
  measurementMethod: "measuring_cup",
  suppliedAmountMl: "120",
  remainingAmountMl: "20.5",
  hasSpill: null,
  wasWaterChanged: "on",
  subjectiveAmount: "less",
};

const CREATE = `mutation ($catId: ID!, $input: CreateWaterRecordInput!) {
  createWaterRecord(catId: $catId, input: $input) {
    id occurredDate occurredTime measurementMethod estimatedIntakeMl subjectiveAmount memo
    contributions { contributors { kind userName } history { action contributorIndex } }
  }
}`;
const UPDATE = `mutation ($catId: ID!, $id: ID!, $input: UpdateWaterRecordInput!) {
  updateWaterRecord(catId: $catId, id: $id, input: $input) {
    id suppliedAmountMl remainingAmountMl estimatedIntakeMl hasSpill memo
  }
}`;
const DELETE = `mutation ($catId: ID!, $id: ID!) {
  deleteWaterRecord(catId: $catId, id: $id)
}`;
const READ = `query ($catId: ID!, $id: ID!) {
  waterRecord(catId: $catId, id: $id) { id }
}`;

const codeOf = (result: Awaited<ReturnType<typeof executeGraphql>>) =>
  result.errors?.[0].extensions.code;

const logs = () =>
  db
    .select({
      recordId: recordChangeLogs.recordId,
      action: recordChangeLogs.action,
      userId: recordChangeLogs.userId,
    })
    .from(recordChangeLogs)
    .orderBy(asc(recordChangeLogs.createdAt));

async function rowOf(id: string) {
  const [row] = await db
    .select()
    .from(waterRecords)
    .where(eq(waterRecords.id, id));
  return row;
}

describe("飲水の記録の書き込み", () => {
  it("追加すると、画面のフォームから保存したときと同じ値と、変更の履歴が残る", async () => {
    const result = await executeGraphql(user, CREATE, {
      catId: "cat-1",
      input: INPUT,
    });

    expect(result.errors).toBe(undefined);
    const created = result.data.createWaterRecord;
    expect(created).toEqual({
      id: expect.any(String),
      occurredDate: "2026-12-24",
      occurredTime: "07:05",
      measurementMethod: "MEASURING_CUP",
      estimatedIntakeMl: 99.5,
      subjectiveAmount: "LESS",
      memo: "台所の器",
      contributions: {
        contributors: [{ kind: "USER", userName: "ユーザー1" }],
        history: [{ action: "CREATE", contributorIndex: 0 }],
      },
    });
    expect(await logs()).toEqual([
      { recordId: created.id, action: "create", userId: "user-1" },
    ]);

    // 画面のフォームが送る値で保存した行と比べる
    const formId = await createWaterRecord(
      "cat-1",
      waterRecordFormSchema.parse(INPUT_AS_FORM),
      userActor(user),
    );
    const {
      id: _a,
      createdAt: _b,
      updatedAt: _c,
      ...byGraphql
    } = await rowOf(created.id);
    const {
      id: _d,
      createdAt: _e,
      updatedAt: _f,
      ...byForm
    } = await rowOf(formId ?? "");
    expect(byGraphql).toEqual(byForm);
  });

  it("編集では、指定した項目だけを変え、null にした項目を空にする", async () => {
    const target = { catId: "cat-1", id: "record-cat-1" };

    const changed = await executeGraphql(user, UPDATE, {
      ...target,
      input: { suppliedAmountMl: 180 },
    });
    expect(changed.data.updateWaterRecord).toEqual({
      id: "record-cat-1",
      suppliedAmountMl: 180,
      remainingAmountMl: 50,
      estimatedIntakeMl: 130,
      hasSpill: true,
      memo: "ふだんの器",
    });

    const cleared = await executeGraphql(user, UPDATE, {
      ...target,
      input: { remainingAmountMl: null, hasSpill: false, memo: null },
    });
    expect(cleared.data.updateWaterRecord).toMatchObject({
      suppliedAmountMl: 180,
      remainingAmountMl: null,
      estimatedIntakeMl: null,
      hasSpill: false,
      memo: null,
    });
    expect((await rowOf("record-cat-1")).occurredAt).toEqual(
      new Date("2026-11-01T08:30:00Z"),
    );
    expect(await logs()).toEqual([
      { recordId: "record-cat-1", action: "update", userId: "user-1" },
      { recordId: "record-cat-1", action: "update", userId: "user-1" },
    ]);
  });

  it("削除すると、記録を読めなくなり、変更の履歴が残る", async () => {
    const target = { catId: "cat-1", id: "record-cat-1" };

    const result = await executeGraphql(user, DELETE, target);

    expect(result.data).toEqual({ deleteWaterRecord: "record-cat-1" });
    expect((await rowOf("record-cat-1")).deletedAt).not.toBeNull();
    expect(codeOf(await executeGraphql(user, READ, target))).toBe("NOT_FOUND");
    expect(codeOf(await executeGraphql(user, DELETE, target))).toBe(
      "NOT_FOUND",
    );
    expect(await logs()).toEqual([
      { recordId: "record-cat-1", action: "delete", userId: "user-1" },
    ]);
  });

  it("入力のエラーは、画面と同じ文言を項目ごとに返し、保存しない", async () => {
    const created = await executeGraphql(user, CREATE, {
      catId: "cat-1",
      input: {
        ...INPUT,
        occurredTime: "25:00",
        suppliedAmountMl: 0,
        remainingAmountMl: null,
      },
    });
    expect(created.errors?.[0].extensions).toEqual({
      code: "BAD_USER_INPUT",
      fieldErrors: {
        occurredTime: ["記録時刻の形式が正しくありません"],
        suppliedAmountMl: ["給水量は0より大きい値を入力してください"],
      },
    });

    // 必ず要る項目は、編集で空にできない
    const updated = await executeGraphql(user, UPDATE, {
      catId: "cat-1",
      id: "record-cat-1",
      input: { occurredDate: null },
    });
    expect(updated.errors?.[0].extensions.fieldErrors).toEqual({
      occurredDate: ["記録日の形式が正しくありません"],
    });
    expect(await logs()).toEqual([]);
  });
});

describe("飲水の記録の認可", () => {
  it("別の家の猫・別の猫の記録は、存在しないものと同じ応答にする", async () => {
    const attempts = (catId: string, id: string) =>
      Promise.all([
        executeGraphql(user, `query ($id: ID!) { cat(id: $id) { id } }`, {
          id: catId,
        }),
        executeGraphql(user, READ, { catId, id }),
        executeGraphql(user, CREATE, { catId, input: INPUT }),
        executeGraphql(user, UPDATE, { catId, id, input: { memo: "x" } }),
        executeGraphql(user, DELETE, { catId, id }),
      ]);

    const missing = await attempts("missing", "record-other");
    expect(missing.map(codeOf)).toEqual(Array(5).fill("NOT_FOUND"));
    expect(await attempts("other", "record-other")).toEqual(missing);

    // 参照できる猫の ID に、別の家の記録の ID を組み合わせたとき
    const target = { catId: "cat-1", id: "record-other" };
    expect(codeOf(await executeGraphql(user, READ, target))).toBe("NOT_FOUND");
    expect(
      codeOf(
        await executeGraphql(user, UPDATE, { ...target, input: { memo: "x" } }),
      ),
    ).toBe("NOT_FOUND");
    expect(codeOf(await executeGraphql(user, DELETE, target))).toBe(
      "NOT_FOUND",
    );

    expect(await rowOf("record-other")).toMatchObject({
      memo: "ふだんの器",
      deletedAt: null,
    });
    expect(await logs()).toEqual([]);
  });

  it("メモリーへ移した猫の記録は、読めるが書き込めない", async () => {
    const target = { catId: "memorial", id: "record-memorial" };

    expect((await executeGraphql(user, READ, target)).data).toEqual({
      waterRecord: { id: "record-memorial" },
    });
    const results = await Promise.all([
      executeGraphql(user, CREATE, { catId: "memorial", input: INPUT }),
      executeGraphql(user, UPDATE, { ...target, input: { memo: "x" } }),
      executeGraphql(user, DELETE, target),
    ]);

    expect(results.map(codeOf)).toEqual(Array(3).fill("FORBIDDEN"));
    expect(await logs()).toEqual([]);
  });
});

describe("飲水の記録の一覧", () => {
  const LIST = `{
    cats {
      id
      waterRecords(first: 20) {
        pageInfo { hasNextPage hasPreviousPage }
        totalCount
        edges { node { id contributions { contributors { userName } } } }
      }
    }
  }`;

  it("猫が増えても、D1 への往復は増えない", async () => {
    queries.length = 0;
    const before = await executeGraphql(user, LIST);
    const queryCount = queries.length;
    expect(before.data.cats).toHaveLength(2);

    const added = Array.from({ length: 10 }, (_, index) => `added-${index}`);
    await db.insert(cats).values(
      added.map((id) => ({
        id,
        name: id,
        sex: "female" as const,
        householdId: "house-1",
      })),
    );
    for (const catId of added) {
      await executeGraphql(user, CREATE, { catId, input: INPUT });
    }
    queries.length = 0;

    const after = await executeGraphql(user, LIST);

    expect(after.errors).toBe(undefined);
    expect(after.data.cats).toHaveLength(12);
    for (const catId of added) {
      expect(
        after.data.cats.find(({ id }: { id: string }) => id === catId)
          .waterRecords,
      ).toEqual({
        pageInfo: { hasNextPage: false, hasPreviousPage: false },
        totalCount: 1,
        edges: [
          {
            node: {
              id: expect.any(String),
              contributions: { contributors: [{ userName: "ユーザー1" }] },
            },
          },
        ],
      });
    }
    // 1 回目は履歴のある記録がなく、見せてよいアイコンを調べる 1 回が省かれている
    expect(queries.length).toBeLessThanOrEqual(queryCount + 1);
  });

  it("別々の AI の接続で保存した記録が増えても、D1 への往復は増えない", async () => {
    const createByAi = (clientId: string) =>
      createWaterRecord("cat-1", waterRecordFormSchema.parse(INPUT_AS_FORM), {
        userId: user.id,
        mcpClientId: clientId,
        apiTokenId: null,
      });
    await createByAi("client-0");
    queries.length = 0;
    await executeGraphql(user, LIST);
    const queryCount = queries.length;

    for (let index = 1; index <= 10; index++) {
      await createByAi(`client-${index}`);
    }
    queries.length = 0;
    const result = await executeGraphql(user, LIST);

    expect(result.errors).toBe(undefined);
    expect(queries).toHaveLength(queryCount);
  });

  it("件数は、クエリで求められたときだけ数える", async () => {
    const countQueries = async (fields: string) => {
      queries.length = 0;
      const result = await executeGraphql(
        user,
        `{ cats { waterRecords { ${fields} } } }`,
      );
      expect(result.errors).toBe(undefined);
      return queries.length;
    };

    const withoutCount = await countQueries("edges { cursor }");
    expect(await countQueries("totalCount edges { cursor }")).toBe(
      withoutCount + 1,
    );
  });

  it("カーソルで、次のページと前のページを読む", async () => {
    await executeGraphql(user, CREATE, { catId: "cat-1", input: INPUT });
    const read = async (args: string, cursor?: string) => {
      const result = await executeGraphql(
        user,
        `query ($cursor: String) {
          cat(id: "cat-1") {
            waterRecords(${args}) {
              pageInfo { hasNextPage hasPreviousPage startCursor endCursor }
              totalCount
              edges { cursor node { occurredDate } }
            }
          }
        }`,
        { cursor },
      );
      return result.data.cat.waterRecords;
    };
    const newest = {
      pageInfo: {
        hasNextPage: true,
        hasPreviousPage: false,
        startCursor: expect.any(String),
        endCursor: expect.any(String),
      },
      totalCount: 2,
      edges: [
        { cursor: expect.any(String), node: { occurredDate: "2026-12-24" } },
      ],
    };

    const first = await read("first: 1, after: $cursor");
    expect(first).toEqual(newest);
    expect(first.edges[0].cursor).toBe(first.pageInfo.endCursor);

    const second = await read(
      "first: 1, after: $cursor",
      first.pageInfo.endCursor,
    );
    expect(second).toMatchObject({
      pageInfo: { hasNextPage: false, hasPreviousPage: true },
      totalCount: 2,
      edges: [{ node: { occurredDate: "2026-11-01" } }],
    });

    expect(
      await read("last: 1, before: $cursor", second.pageInfo.startCursor),
    ).toEqual(newest);
    expect(
      await read("first: 1, after: $cursor", second.pageInfo.endCursor),
    ).toEqual({
      pageInfo: {
        hasNextPage: false,
        hasPreviousPage: true,
        startCursor: null,
        endCursor: null,
      },
      totalCount: 2,
      edges: [],
    });
  });
});
