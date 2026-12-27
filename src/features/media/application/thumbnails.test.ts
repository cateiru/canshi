// @vitest-environment node
import { eq } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { type MediaAsset, mediaAssets } from "@/db/schema";
import { createTestDb, type TestDb } from "@/db/testing/testDb";
import { insertHouseholds } from "@/features/graphql/testing/fixtures";
import { buildMinimalExifTiff, buildPngChunk } from "../domain/exif";
import { MAX_THUMBNAIL_ATTEMPTS } from "../domain/thumbnailQueue";
import {
  deleteMediaAssetRows,
  storePendingMediaAsset,
} from "../infrastructure/storage";
import { createPng, solidPng } from "../testing/createPng";
import { createFakeBucket } from "../testing/fakeBucket";
import {
  createThumbnails,
  createWaitingThumbnails,
  type ThumbnailEnv,
} from "./thumbnails";

vi.mock("@/db/client", () => import("@/db/testing/testDb"));

let r2: ReturnType<typeof createFakeBucket>;
vi.mock("@opennextjs/cloudflare", () => ({
  getCloudflareContext: () => ({ env: { MEDIA_BUCKET: r2.bucket } }),
}));

const RED = [255, 0, 0, 255] as const;
const MP4 = new Uint8Array([
  0, 0, 0, 0x18, 0x66, 0x74, 0x79, 0x70, 0x69, 0x73, 0x6f, 0x6d, 0, 0, 2, 0,
]);

let db: TestDb;
/** 画像処理の Worker（`canshi-image`）の代わり */
const processor =
  vi.fn<(url: string, init: RequestInit) => Promise<Response>>();
let env: ThumbnailEnv;

beforeEach(async () => {
  ({ db } = await createTestDb());
  await insertHouseholds(db);
  r2 = createFakeBucket();
  processor.mockReset();
  processor.mockImplementation(async () => new Response("サムネイル"));
  env = {
    DB: {} as D1Database,
    MEDIA_BUCKET: r2.bucket,
    IMAGE_PROCESSOR: { fetch: processor } as unknown as Fetcher,
  };
  vi.spyOn(console, "error").mockImplementation(() => {});
  vi.spyOn(console, "warn").mockImplementation(() => {});
});
afterEach(() => {
  vi.restoreAllMocks();
});

const png = (width = 8, height = 8) =>
  new Blob([new Uint8Array(solidPng(width, height, [...RED]))]);

const uploadPhoto = (file = png()) =>
  storePendingMediaAsset({ file }, "user-1");
const uploadVideo = () =>
  storePendingMediaAsset(
    { file: new Blob([MP4]), thumbnail: png(64, 36) },
    "user-1",
  );

async function read(id: string): Promise<MediaAsset | undefined> {
  const [row] = await db
    .select()
    .from(mediaAssets)
    .where(eq(mediaAssets.id, id));
  return row;
}

const text = (key: string) => new TextDecoder().decode(r2.contents.get(key));
const failWith = (status: number, code: string) =>
  processor.mockImplementation(async () =>
    Response.json({ error: { code } }, { status }),
  );
/** 定期実行の対象になる、アップロードから時間がたった後 */
const later = () => new Date(Date.now() + 10 * 60_000);

describe("アップロードした後のサムネイル", () => {
  it("アップロードでは作らず、後から作って置き換える", async () => {
    const asset = await uploadPhoto();
    expect(processor).not.toHaveBeenCalled();
    expect(asset).toMatchObject({
      thumbnailObjectKey: null,
      thumbnailAttempts: 0,
    });

    await createThumbnails([asset], env);

    const key = `${asset.objectKey}.thumb.webp`;
    expect(await read(asset.id)).toMatchObject({
      thumbnailObjectKey: key,
      thumbnailSizeBytes: new TextEncoder().encode("サムネイル").length,
      thumbnailAttempts: null,
    });
    expect(text(key)).toBe("サムネイル");
  });

  // 以前は 400 万画素を超える画像を、縮小した候補がないと断っていた
  it("大きい写真も、縮小した候補なしで受け付ける", async () => {
    const asset = await uploadPhoto(png(4000, 3000));
    expect(asset).toMatchObject({ width: 4000, height: 3000 });
    await createThumbnails([asset], env);
    expect((await read(asset.id))?.thumbnailObjectKey).not.toBeNull();
  });

  it("EXIF の向きを渡す", async () => {
    const rotated = createPng(8, 4, () => [...RED], [
      buildPngChunk("eXIf", buildMinimalExifTiff(6)),
    ]);
    const asset = await uploadPhoto(new Blob([new Uint8Array(rotated)]));
    expect(asset).toMatchObject({ width: 4, height: 8 });

    await createThumbnails([asset], env);
    expect(processor.mock.calls[0][0]).toMatch(/\/thumbnail\?orientation=6$/);
  });

  it("動画は、ブラウザで切り出した場面から作り、作り終えたら場面を消す", async () => {
    const asset = await uploadVideo();
    const frameKey = `${asset.objectKey}.frame`;
    expect(asset).toMatchObject({ width: 64, height: 36 });
    expect(asset.thumbnailSizeBytes).toBeGreaterThan(0);
    const frame = r2.contents.get(frameKey);

    await createThumbnails([asset], env);

    expect(processor.mock.calls[0][1].body).toEqual(frame);
    expect([...r2.keys].sort()).toEqual([
      asset.objectKey,
      `${asset.objectKey}.thumb.webp`,
    ]);
  });
});

describe("サムネイルを作れなかったとき", () => {
  it("写真は残り、定期実行で作り直す", async () => {
    const asset = await uploadPhoto();
    failWith(502, "container_failed");
    await createThumbnails([asset], env);
    expect(await read(asset.id)).toMatchObject({
      thumbnailObjectKey: null,
      thumbnailAttempts: 1,
    });
    expect(r2.keys).toContain(asset.objectKey);

    processor.mockImplementation(async () => new Response("作り直し"));
    await createWaitingThumbnails(env, later());
    expect(text(`${asset.objectKey}.thumb.webp`)).toBe("作り直し");
  });

  it.each([
    ["混んでいる", () => failWith(503, "busy")],
    [
      "バインディングがない",
      () => {
        env.IMAGE_PROCESSOR = undefined;
      },
    ],
  ])("%s ときは回数に数えず、残りも次の機会に回す", async (_, arrange) => {
    const assets = [await uploadPhoto(), await uploadPhoto()];
    arrange();
    await createThumbnails(assets, env);
    expect(processor.mock.calls.length).toBeLessThanOrEqual(1);
    for (const { id } of assets) {
      expect((await read(id))?.thumbnailAttempts).toBe(0);
    }
  });

  it("壊れているなど、画像のせいなら、もう作ろうとしない", async () => {
    const asset = await uploadPhoto();
    failWith(422, "too_many_pixels");
    await createThumbnails([asset], env);
    await createWaitingThumbnails(env, later());
    expect(processor).toHaveBeenCalledTimes(1);
    expect((await read(asset.id))?.thumbnailAttempts).toBe(
      MAX_THUMBNAIL_ATTEMPTS,
    );
  });

  it("失敗し続けたら諦める。ほかの画像は作る", async () => {
    const broken = await uploadPhoto();
    processor.mockRejectedValue(new Error("接続が切れた"));
    for (let i = 0; i < MAX_THUMBNAIL_ATTEMPTS + 1; i++) {
      await createWaitingThumbnails(env, later());
    }
    expect(processor).toHaveBeenCalledTimes(MAX_THUMBNAIL_ATTEMPTS);

    processor.mockImplementation(async () => new Response("サムネイル"));
    const next = await uploadPhoto();
    await createWaitingThumbnails(env, later());
    expect((await read(next.id))?.thumbnailObjectKey).not.toBeNull();
    expect((await read(broken.id))?.thumbnailObjectKey).toBeNull();
  });

  it("アップロードしたばかりのものは、定期実行で重ねて作らない", async () => {
    await uploadPhoto();
    await createWaitingThumbnails(env);
    expect(processor).not.toHaveBeenCalled();
  });

  it("この仕組みより前のサムネイルのない画像（共通のごはん商品など）は、対象にしない", async () => {
    await db.insert(mediaAssets).values({
      recordType: "catalog_food_product",
      recordId: "catalog-1",
      objectKey: "catalog",
      mimeType: "image/jpeg",
      createdAt: new Date(0),
    });
    await createWaitingThumbnails(env, later());
    expect(processor).not.toHaveBeenCalled();
  });
});

describe("作っている間に削除されたとき", () => {
  it("サムネイルのファイルを残さない", async () => {
    const asset = await uploadPhoto();
    processor.mockImplementation(async () => {
      await deleteMediaAssetRows([asset], env);
      return new Response("サムネイル");
    });
    await createThumbnails([asset], env);
    expect([...r2.keys]).toEqual([]);
  });

  it("R2 から消した後、行を消す前に置かれたものも消す", async () => {
    const asset = await uploadPhoto();
    const { delete: remove } = r2.bucket;
    r2.bucket.delete = async (keys) => {
      r2.bucket.delete = remove;
      await remove(keys);
      await r2.bucket.put(`${asset.objectKey}.thumb.webp`, "間に置かれた");
    };
    await deleteMediaAssetRows([asset], env);
    expect([...r2.keys]).toEqual([]);
  });

  it("動画は、切り出した場面も消す", async () => {
    const asset = await uploadVideo();
    await deleteMediaAssetRows([asset], env);
    expect([...r2.keys]).toEqual([]);
  });
});
