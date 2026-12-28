// @vitest-environment node
import { asc } from "drizzle-orm";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  type MediaAsset,
  mediaAssets,
  poopRecords,
  type User,
} from "@/db/schema";
import { createTestDb, type TestDb } from "@/db/testing/testDb";
import {
  createGraphqlBuilder,
  graphqlObjectRef,
} from "@/features/graphql/presentation/builder";
import { defineSavePayload } from "@/features/graphql/presentation/savePayload";
import {
  errorCodeOf,
  executeGraphql,
} from "@/features/graphql/testing/executeGraphql";
import { insertHouseholds } from "@/features/graphql/testing/fixtures";
import { createFakeBucket } from "../testing/fakeBucket";
import {
  defineMediaGraphql,
  MEDIA_ASSET_IDS_INPUT,
  recordMediaField,
  saveInputMedia,
} from "./graphql";

vi.mock("@/db/client", () => import("@/db/testing/testDb"));

let db: TestDb;
let queries: string[];
let user: User;
let r2: ReturnType<typeof createFakeBucket>;

/** 記録に付いた写真 1 枚。`id` は `<記録>-<番号>` */
const attached = (
  id: string,
  values: Partial<MediaAsset> = {},
): typeof mediaAssets.$inferInsert => ({
  id,
  catId: "cat-1",
  uploadedByUserId: "user-1",
  recordType: "poop_record",
  recordId: "poop-1",
  objectKey: `poop_record/${id}`,
  thumbnailObjectKey: `poop_record/${id}.thumb`,
  mimeType: "image/png",
  sizeBytes: 1000,
  ...values,
});
const draft = (id: string, values: Partial<MediaAsset> = {}) =>
  attached(id, { catId: null, recordType: "pending", recordId: id, ...values });

beforeEach(async () => {
  ({ db, queries } = await createTestDb());
  ({ user } = await insertHouseholds(db));
  await db.insert(poopRecords).values(
    [
      ["poop-1", "cat-1"],
      ["poop-2", "cat-1"],
      ["poop-memorial", "memorial"],
      ["poop-other", "other"],
    ].map(([id, catId]) => ({
      id,
      catId,
      occurredAt: new Date("2026-11-01T08:30:00Z"),
      consistency: "normal" as const,
    })),
  );
  const assets = [
    attached("poop-1-b", { sortOrder: 1 }),
    attached("poop-1-a", { sortOrder: 0, width: 640, height: 480 }),
    attached("poop-2-a", {
      recordId: "poop-2",
      mimeType: "video/mp4",
      thumbnailObjectKey: null,
    }),
    attached("memorial-a", { catId: "memorial", recordId: "poop-memorial" }),
    attached("other-a", { catId: "other", recordId: "poop-other" }),
    draft("draft-1"),
    draft("draft-2"),
    draft("draft-of-other", { uploadedByUserId: "user-2" }),
  ];
  await db.insert(mediaAssets).values(assets);
  r2 = createFakeBucket(
    assets.flatMap(({ objectKey, thumbnailObjectKey }) =>
      thumbnailObjectKey ? [objectKey, thumbnailObjectKey] : [objectKey],
    ),
  );
});

const execute = (query: string, variables?: Record<string, unknown>) =>
  executeGraphql(user, query, variables, { env: { MEDIA_BUCKET: r2.bucket } });

async function storedIds() {
  const rows = await db
    .select({ id: mediaAssets.id })
    .from(mediaAssets)
    .orderBy(asc(mediaAssets.id));
  return rows.map(({ id }) => id);
}

describe("写真・動画の削除", () => {
  const DELETE = `mutation ($id: ID!) { deleteMediaAsset(id: $id) }`;
  const DISCARD = `mutation ($id: ID!) { discardPendingMedia(id: $id) }`;

  it("添付した写真を、R2 のファイルごと削除する", async () => {
    expect(await execute(DELETE, { id: "poop-1-a" })).toEqual({
      data: { deleteMediaAsset: "poop-1-a" },
    });
    expect(await storedIds()).not.toContain("poop-1-a");
    expect(r2.keys).not.toContain("poop_record/poop-1-a");
    expect(r2.keys).not.toContain("poop_record/poop-1-a.thumb");
  });

  it("別の家の猫・メモリーへ移した猫・ほかの人の下書きは、存在しないものと同じに扱う", async () => {
    const before = await storedIds();
    const missing = await execute(DELETE, { id: "missing" });

    expect(missing.errors?.[0]).toMatchObject({
      message: "メディアが見つかりませんでした",
      extensions: { code: "NOT_FOUND" },
    });
    for (const id of ["other-a", "memorial-a", "draft-of-other"]) {
      expect((await execute(DELETE, { id })).errors?.[0].message).toBe(
        missing.errors?.[0].message,
      );
    }
    expect(await storedIds()).toEqual(before);
  });

  it("取り消した下書きを削除する。記録に付いた写真とほかの人の下書きは残し、どちらも成功にする", async () => {
    for (const id of ["draft-1", "poop-1-a", "draft-of-other", "missing"]) {
      expect(await execute(DISCARD, { id })).toEqual({
        data: { discardPendingMedia: id },
      });
    }
    const ids = await storedIds();
    expect(ids).not.toContain("draft-1");
    expect(ids).toEqual(expect.arrayContaining(["poop-1-a", "draft-of-other"]));
  });

  it("R2 から消せなかったときは、行を残して中身のわからないエラーにする", async () => {
    r2.bucket.delete = async () => {
      throw new Error("R2 の都合");
    };
    const result = await execute(DELETE, { id: "poop-1-a" });

    expect(errorCodeOf(result)).toBe("INTERNAL_SERVER_ERROR");
    expect(JSON.stringify(result)).not.toContain("R2 の都合");
    expect(await storedIds()).toContain("poop-1-a");
  });
});

/** 写真を持つ記録の代わり。記録ごとの定義で使う部品（読み取り・保存の結果）を、まとめて確かめる */
function createRecordSchema() {
  const builder = createGraphqlBuilder();
  defineMediaGraphql(builder);
  const recordRef = graphqlObjectRef<{ id: string }>("PoopRecord")(builder);
  builder.objectType(recordRef, {
    fields: (t) => ({
      id: t.exposeID("id"),
      media: t.field(recordMediaField(builder, "poop_record")),
    }),
  });
  const payload = defineSavePayload(builder, "PoopRecord", recordRef, {
    hasMedia: true,
  });
  builder.queryField("records", (t) =>
    t.field({
      type: [recordRef],
      args: { ids: t.arg.idList({ required: true }) },
      resolve: (_parent, { ids }) => ids.map((id) => ({ id })),
    }),
  );
  builder.mutationField("save", (t) =>
    t.field({
      type: payload,
      args: {
        id: t.arg.id({ required: true }),
        ids: t.arg.idList(MEDIA_ASSET_IDS_INPUT),
      },
      resolve: async (_parent, { id, ids }, ctx) => ({
        mediaError: await saveInputMedia(ctx, "poop_record", id, ids),
        item: { id },
      }),
    }),
  );
  return builder.toSchema();
}

const executeRecord = (query: string, variables?: Record<string, unknown>) =>
  executeGraphql(user, query, variables, {
    env: { MEDIA_BUCKET: r2.bucket },
    schema: createRecordSchema(),
  });

describe("記録に添付した写真・動画", () => {
  it("記録ごとに、表示する順に返す。D1 への往復は記録の数によらず 1 回", async () => {
    queries.length = 0;
    const { data, errors } = await executeRecord(
      `{ records(ids: ["poop-1", "poop-2", "none"]) {
        id media { id kind mimeType sizeBytes width height url thumbnailUrl }
      } }`,
    );

    expect(errors).toBeUndefined();
    expect(queries).toHaveLength(1);
    const [first, second, none] = data.records;
    expect(first.media.map(({ id }: { id: string }) => id)).toEqual([
      "poop-1-a",
      "poop-1-b",
    ]);
    expect(first.media[0]).toEqual({
      id: "poop-1-a",
      kind: "IMAGE",
      mimeType: "image/png",
      sizeBytes: 1000,
      width: 640,
      height: 480,
      url: "/media/poop-1-a",
      thumbnailUrl: "/media/poop-1-a/thumbnail",
    });
    // サムネイルをまだ作れていなくても、同じ URL で元の場面を返せる
    expect(second.media).toMatchObject([
      { kind: "VIDEO", thumbnailUrl: "/media/poop-2-a/thumbnail" },
    ]);
    expect(none.media).toEqual([]);
  });
});

describe("記録を保存するときの添付", () => {
  const SAVE = `mutation ($id: ID!, $ids: [ID!]) {
    save(id: $id, ids: $ids) {
      record { id media { id } }
      mediaError { code message }
    }
  }`;
  const save = async (variables: { id: string; ids?: string[] | null }) => {
    const { data, errors } = await executeRecord(SAVE, variables);
    expect(errors).toBeUndefined();
    return {
      media: data.save.record.media.map(({ id }: { id: string }) => id),
      mediaError: data.save.mediaError,
    };
  };

  it("指定した順に並べ、下書きを付け、含めなかったものを削除する", async () => {
    expect(
      await save({ id: "poop-1", ids: ["draft-2", "poop-1-b", "draft-2"] }),
    ).toEqual({ media: ["draft-2", "poop-1-b"], mediaError: null });
    expect(await storedIds()).not.toContain("poop-1-a");
    expect(r2.keys).not.toContain("poop_record/poop-1-a");
  });

  it("省略すると変えず、null か空の配列なら全部外す", async () => {
    expect(await save({ id: "poop-1" })).toEqual({
      media: ["poop-1-a", "poop-1-b"],
      mediaError: null,
    });
    expect(await save({ id: "poop-1", ids: null })).toEqual({
      media: [],
      mediaError: null,
    });
    expect(await save({ id: "poop-2", ids: [] })).toEqual({
      media: [],
      mediaError: null,
    });
  });

  it("見つからない・ほかの人の・別の記録の添付は付けず、理由を画面と同じ文言で返す", async () => {
    expect(
      await save({
        id: "poop-1",
        ids: ["draft-1", "draft-of-other", "poop-2-a", "missing"],
      }),
    ).toEqual({
      media: ["draft-1"],
      mediaError: {
        code: "MEDIA_NOT_FOUND",
        message:
          "記録は保存しましたが、3 件の添付が見つかりませんでした。もう一度選び直してから保存してください",
      },
    });
    expect(await storedIds()).toEqual(
      expect.arrayContaining(["draft-of-other", "poop-2-a"]),
    );
  });

  it("別の家の記録には付けられない", async () => {
    expect(
      (await save({ id: "poop-other", ids: ["draft-1"] })).mediaError,
    ).toEqual({
      code: "RECORD_NOT_FOUND",
      message: "記録は保存しましたが、添付先の記録が見つかりませんでした",
    });
    expect(await storedIds()).toContain("other-a");
  });

  it("サーバーのエラーでも、保存できた記録と一緒に理由を返す", async () => {
    r2.bucket.delete = async () => {
      throw new Error("R2 の都合");
    };
    expect(await save({ id: "poop-1", ids: ["poop-1-a"] })).toEqual({
      media: ["poop-1-a", "poop-1-b"],
      mediaError: {
        code: "FAILED",
        message:
          "記録は保存しましたが、添付を保存できませんでした。もう一度保存してください",
      },
    });
  });
});
