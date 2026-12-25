import { eq } from "drizzle-orm";
import type { SQLiteColumn, SQLiteTable } from "drizzle-orm/sqlite-core";
import { beforeEach, describe, expect, it } from "vitest";
import { cats, mediaAssets, recordChangeLogs, type User } from "@/db/schema";
import { createTestDb, type TestDb } from "@/db/testing/testDb";
import { createFakeBucket } from "@/features/media/testing/fakeBucket";
import { errorCodeOf, executeGraphql } from "./executeGraphql";
import { insertHouseholds } from "./fixtures";

type RecordTable = SQLiteTable & {
  id: SQLiteColumn;
  deletedAt: SQLiteColumn;
};

type CatRecordCase<Table extends RecordTable> = {
  /** 型の名前（`PoopRecord` など） */
  name: string;
  table: Table;
  /** 記録を入れる前に、記録が参照する行（薬など）を入れる */
  prepare?: (db: TestDb) => Promise<unknown>;
  /** 記録の行の、ID・猫のほかの列。`at` は一覧を並べるのに使う日時 */
  values: (
    at: Date,
    catId: string,
  ) => Omit<Table["$inferInsert"], "id" | "catId" | "deletedAt">;
  createInput: Record<string, unknown>;
  /** 1 つの項目だけを変える編集の入力 */
  updateInput: Record<string, unknown>;
  /** 写真・動画を添付できるか */
  hasMedia?: boolean;
  /** 猫の項目にページに分けた一覧（`Cat.<名前>s`）があるか。false なら、一覧は機能ごとのテストで確かめる */
  hasCatList?: boolean;
};

/**
 * 猫に属する記録（`defineCatRecord`・`defineCatRecordSave`）のどれにも当てはまる決まりを確かめる：
 * 認可、変更の履歴、カーソルのページ、D1 への往復の数、添付。項目ごとの値は、機能ごとのテストで確かめる。
 *
 * 呼び出すテストでは、`@/db/client` を `@/db/testing/testDb` に差し替えておくこと
 */
export function testCatRecordGraphql<Table extends RecordTable>({
  name,
  table,
  values,
  createInput,
  updateInput,
  prepare,
  hasMedia = false,
  hasCatList = true,
}: CatRecordCase<Table>) {
  const field = name.charAt(0).toLowerCase() + name.slice(1);
  const recordType = name.replace(/(?<!^)[A-Z]/g, "_$&").toLowerCase();
  const CREATE = `mutation ($catId: ID!, $input: Create${name}Input!) {
    saved: create${name}(catId: $catId, input: $input) { record { id } }
  }`;
  const UPDATE = `mutation ($catId: ID!, $id: ID!, $input: Update${name}Input!) {
    saved: update${name}(catId: $catId, id: $id, input: $input) { record { id } }
  }`;
  const DELETE = `mutation ($catId: ID!, $id: ID!) {
    deleted: delete${name}(catId: $catId, id: $id)
  }`;
  const READ = `query ($catId: ID!, $id: ID!) {
    record: ${field}(catId: $catId, id: $id) { id }
  }`;

  let db: TestDb;
  let queries: string[];
  let user: User;

  async function insertRecord(id: string, catId: string, at: string) {
    await db.insert(table).values({
      id,
      catId,
      ...values(new Date(at), catId),
    } as Table["$inferInsert"]);
  }

  const rowOf = async (id: string) =>
    (await db.select().from(table).where(eq(table.id, id)))[0];

  const logs = () =>
    db
      .select({
        recordType: recordChangeLogs.recordType,
        recordId: recordChangeLogs.recordId,
        action: recordChangeLogs.action,
        userId: recordChangeLogs.userId,
      })
      .from(recordChangeLogs);

  describe("ほかの記録と同じ決まり", () => {
    beforeEach(async () => {
      ({ db, queries } = await createTestDb());
      ({ user } = await insertHouseholds(db));
      await prepare?.(db);
      for (const catId of ["cat-1", "memorial", "other"]) {
        await insertRecord(`record-${catId}`, catId, "2026-11-01T08:30:00Z");
      }
    });

    it("別の家の猫・別の猫の記録は、存在しないものと同じ応答にする", async () => {
      const before = await rowOf("record-other");
      const attempts = (catId: string, id: string) =>
        Promise.all([
          executeGraphql(user, READ, { catId, id }),
          executeGraphql(user, UPDATE, { catId, id, input: updateInput }),
          executeGraphql(user, DELETE, { catId, id }),
          executeGraphql(user, CREATE, { catId, input: createInput }),
        ]);

      const missing = await attempts("missing", "record-other");
      expect(missing.map(errorCodeOf)).toEqual(Array(4).fill("NOT_FOUND"));
      expect(await attempts("other", "record-other")).toEqual(missing);

      // 参照できる猫の ID に、別の家の記録の ID を組み合わせたとき
      const target = { catId: "cat-1", id: "record-other" };
      const crossed = await Promise.all([
        executeGraphql(user, READ, target),
        executeGraphql(user, UPDATE, { ...target, input: updateInput }),
        executeGraphql(user, DELETE, target),
      ]);
      expect(crossed.map(errorCodeOf)).toEqual(Array(3).fill("NOT_FOUND"));

      expect(await rowOf("record-other")).toEqual(before);
      expect(await logs()).toEqual([]);
    });

    it("メモリーへ移した猫の記録は、読めるが書き込めない", async () => {
      const target = { catId: "memorial", id: "record-memorial" };

      expect((await executeGraphql(user, READ, target)).data).toEqual({
        record: { id: "record-memorial" },
      });
      const results = await Promise.all([
        executeGraphql(user, CREATE, {
          catId: "memorial",
          input: createInput,
        }),
        executeGraphql(user, UPDATE, { ...target, input: updateInput }),
        executeGraphql(user, DELETE, target),
      ]);

      expect(results.map(errorCodeOf)).toEqual(Array(3).fill("FORBIDDEN"));
      expect(await logs()).toEqual([]);
    });

    it("追加・編集・削除のたびに、変更の履歴が残る。削除した記録は読めない", async () => {
      const created = await executeGraphql(user, CREATE, {
        catId: "cat-1",
        input: createInput,
      });
      expect(created.errors).toBe(undefined);
      const { id } = created.data.saved.record;
      const target = { catId: "cat-1", id };
      const updated = await executeGraphql(user, UPDATE, {
        ...target,
        input: updateInput,
      });
      expect(updated.data).toEqual({ saved: { record: { id } } });
      expect((await executeGraphql(user, DELETE, target)).data).toEqual({
        deleted: id,
      });

      expect(await logs()).toEqual(
        ["create", "update", "delete"].map((action) => ({
          recordType,
          recordId: id,
          action,
          userId: "user-1",
        })),
      );
      const results = await Promise.all([
        executeGraphql(user, READ, target),
        executeGraphql(user, UPDATE, { ...target, input: updateInput }),
        executeGraphql(user, DELETE, target),
      ]);
      expect(results.map(errorCodeOf)).toEqual(Array(3).fill("NOT_FOUND"));
    });

    it.runIf(hasCatList)(
      "一覧は新しい順で、カーソルで次のページと前のページを読む",
      async () => {
        await insertRecord("newest", "cat-1", "2026-11-03T08:30:00Z");
        await insertRecord("middle", "cat-1", "2026-11-02T08:30:00Z");
        const read = async (args: string) => {
          const { data, errors } = await executeGraphql(
            user,
            `{ cat(id: "cat-1") { records: ${field}s(${args}) {
            pageInfo { hasNextPage hasPreviousPage startCursor endCursor }
            totalCount
            edges { node { id } }
          } } }`,
          );
          expect(errors).toBe(undefined);
          const { pageInfo, totalCount, edges } = data.cat.records;
          expect(totalCount).toBe(3);
          return {
            ids: edges.map(({ node }: { node: { id: string } }) => node.id),
            ...pageInfo,
          };
        };

        const first = await read("first: 1");
        expect(first).toMatchObject({
          ids: ["newest"],
          hasNextPage: true,
          hasPreviousPage: false,
        });
        const second = await read(`first: 1, after: "${first.endCursor}"`);
        expect(second).toMatchObject({
          ids: ["middle"],
          hasNextPage: true,
          hasPreviousPage: true,
        });
        expect(
          await read(`last: 1, before: "${second.startCursor}"`),
        ).toMatchObject({ ids: ["newest"], hasPreviousPage: false });
        expect(await read("first: 3")).toMatchObject({
          ids: ["newest", "middle", "record-cat-1"],
          hasNextPage: false,
        });
      },
    );

    it.runIf(hasCatList)("猫が増えても、D1 への往復は増えない", async () => {
      const LIST = `{ cats { id records: ${field}s(first: 20) {
        totalCount
        edges { node {
          id
          ${hasMedia ? "media { id }" : ""}
          contributions { contributors { userName } }
        } }
      } } }`;
      await executeGraphql(user, CREATE, {
        catId: "cat-1",
        input: createInput,
      });
      queries.length = 0;
      const before = await executeGraphql(user, LIST);
      const queryCount = queries.length;
      expect(before.errors).toBe(undefined);

      const added = ["added-1", "added-2", "added-3"];
      await db.insert(cats).values(
        added.map((id) => ({
          id,
          name: id,
          sex: "female" as const,
          householdId: "house-1",
        })),
      );
      for (const catId of added) {
        await executeGraphql(user, CREATE, { catId, input: createInput });
      }
      queries.length = 0;
      const after = await executeGraphql(user, LIST);

      expect(
        after.data.cats
          .filter(({ id }: { id: string }) => added.includes(id))
          .map(
            ({ records }: { records: { totalCount: number } }) =>
              records.totalCount,
          ),
      ).toEqual([1, 1, 1]);
      expect(queries).toHaveLength(queryCount);
    });

    it.runIf(hasMedia)(
      "写真を付けて保存できる。付けられなかったときは、記録と一緒に理由を返す",
      async () => {
        await db.insert(mediaAssets).values({
          id: "draft",
          uploadedByUserId: "user-1",
          recordType: "pending",
          recordId: "draft",
          objectKey: "pending/draft",
          mimeType: "image/png",
          sizeBytes: 1000,
        });
        const { bucket } = createFakeBucket(["pending/draft"]);
        const save = async (
          operation: "create" | "update",
          args: string,
          input: Record<string, unknown>,
        ) => {
          const { data, errors } = await executeGraphql(
            user,
            `mutation ($input: ${operation === "create" ? "Create" : "Update"}${name}Input!) {
              saved: ${operation}${name}(${args}, input: $input) {
                record { id media { id } }
                mediaError { code }
              }
            }`,
            { input },
            { env: { MEDIA_BUCKET: bucket } },
          );
          expect(errors).toBe(undefined);
          return data.saved;
        };

        const created = await save("create", `catId: "cat-1"`, {
          ...createInput,
          mediaAssetIds: ["draft"],
        });
        expect(created).toEqual({
          record: { id: expect.any(String), media: [{ id: "draft" }] },
          mediaError: null,
        });

        const target = `catId: "cat-1", id: "${created.record.id}"`;
        expect(
          (await save("update", target, updateInput)).record.media,
        ).toEqual([{ id: "draft" }]);
        expect(
          await save("update", target, {
            ...updateInput,
            mediaAssetIds: ["draft", "missing"],
          }),
        ).toEqual({
          record: { id: created.record.id, media: [{ id: "draft" }] },
          mediaError: { code: "MEDIA_NOT_FOUND" },
        });
      },
    );
  });
}
