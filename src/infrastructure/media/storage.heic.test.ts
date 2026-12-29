// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { mediaAssets } from "@/db/schema";
import { createTestDb, TEST_D1, type TestDb } from "@/db/testing/testDb";
import { insertHouseholds } from "@/features/graphql/testing/fixtures";
import { solidPng } from "@/features/media/testing/createPng";
import { createFakeBucket } from "@/features/media/testing/fakeBucket";
import { type MediaEnv, storePendingMediaAsset } from "./storage";

/*
 * 変換した画素・向き・消した情報は、画像処理の Worker のテスト（`packages/image/container/heic_test.go`）で確かめる。
 * ここでは、渡すものと、返ってきたものの扱いだけを確かめる
 */

vi.mock("@/db/client", () => import("@/db/testing/testDb"));

/** 画像処理の Worker（`canshi-image`）の代わり */
const processor =
  vi.fn<(url: string, init: RequestInit) => Promise<Response>>();
let r2: ReturnType<typeof createFakeBucket>;
let env: MediaEnv;

const HEIC = new TextEncoder().encode(
  "\0\0\0\x18ftypheic\0\0\0\0mif1heicGPS 35.0 135.0",
);
const MP4 = new TextEncoder().encode("\0\0\0\x18ftypisom\0\0\0\0isommp41");
/** 3000 × 4000 の寸法だけを持つ JPEG（SOI・SOF0・EOI） */
const JPEG = new Uint8Array([
  ...[0xff, 0xd8, 0xff, 0xc0, 0, 11, 8, 4000 >> 8, 4000 & 0xff],
  ...[3000 >> 8, 3000 & 0xff, 1, 1, 0x11, 0, 0xff, 0xd9],
]);

let db: TestDb;

beforeEach(async () => {
  ({ db } = await createTestDb());
  await insertHouseholds(db);
  r2 = createFakeBucket();
  env = {
    DB: TEST_D1,
    MEDIA_BUCKET: r2.bucket,
    IMAGE_PROCESSOR: { fetch: processor } as unknown as Fetcher,
  };
  processor.mockReset();
  processor.mockImplementation(async () => new Response(JPEG));
  vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => {
  vi.restoreAllMocks();
});

const upload = (thumbnail?: Blob, body = HEIC) =>
  storePendingMediaAsset({ file: new Blob([body]), thumbnail }, "user-1", env);

describe("HEIC の写真の保存", () => {
  it("JPEG に変換し、元の HEIC の代わりに保存する", async () => {
    const asset = await upload();

    expect(processor).toHaveBeenCalledTimes(1);
    const [url, init] = processor.mock.calls[0];
    expect(new URL(url).pathname).toBe("/jpeg");
    expect(init.body).toEqual(HEIC);
    expect(asset).toMatchObject({
      mimeType: "image/jpeg",
      sizeBytes: JPEG.length,
      width: 3000,
      height: 4000,
      // サムネイルは、ほかの写真と同じく後から作る
      thumbnailAttempts: 0,
    });
    expect([...r2.contents]).toEqual([[asset.objectKey, JPEG]]);
  });

  it("ほかの形式の写真は変換しない", async () => {
    const png = new Uint8Array(solidPng(8, 8, [255, 0, 0, 255]));
    expect(await upload(undefined, png)).toMatchObject({
      mimeType: "image/png",
    });
    expect(processor).not.toHaveBeenCalled();
  });

  it("動画の 1 場面の HEIC も、JPEG に変換する", async () => {
    const asset = await upload(new Blob([HEIC]), MP4);
    expect(asset).toMatchObject({ mimeType: "video/mp4", width: 3000 });
    expect(r2.contents.get(`${asset.objectKey}.frame`)).toEqual(JPEG);
  });

  it.each([
    ["壊れている", 422, 400, "画像を読み込めませんでした"],
    ["混んでいる", 503, 503, "時間をおいて"],
    ["時間内に終わらない", 504, 503, "時間をおいて"],
  ])(
    "%sときは、何も保存せずに断る",
    async (_, processorStatus, status, message) => {
      processor.mockImplementation(
        async () => new Response(null, { status: processorStatus }),
      );
      await expect(upload()).rejects.toMatchObject({
        status,
        message: expect.stringContaining(message),
      });
      expect(r2.keys.size).toBe(0);
      expect(await db.select().from(mediaAssets)).toEqual([]);
    },
  );
});
