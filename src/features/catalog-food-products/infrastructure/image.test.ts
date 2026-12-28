// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  buildMinimalExifTiff,
  buildPngChunk,
} from "@/features/media/domain/exif";
import type { ImageProcessorEnv } from "@/features/media/infrastructure/imageProcessor";
import { solidPng } from "@/features/media/testing/createPng";
import { toCatalogImage } from "./image";

/*
 * 切り抜き・縮小・向き・透明な部分の画素は、画像処理の Worker のテスト（`packages/image/container/server_test.go`）で
 * 確かめる。ここでは、渡すものと、返ってきたものの扱いだけを確かめる
 */

/** 寸法だけを持つ JPEG（SOI・SOF0・EOI） */
function jpegOf(width: number, height: number) {
  return new Uint8Array([
    ...[0xff, 0xd8, 0xff, 0xc0, 0, 11, 8],
    ...[height >> 8, height & 0xff, width >> 8, width & 0xff],
    ...[1, 1, 0x11, 0, 0xff, 0xd9],
  ]);
}

/** 寸法だけを変えた、中身のない PNG */
function pngOf(width: number, height: number) {
  const header = new Uint8Array(13);
  const view = new DataView(header.buffer);
  view.setUint32(0, width, false);
  view.setUint32(4, height, false);
  header.set([8, 6, 0, 0, 0], 8);
  const png = solidPng(1, 1, [255, 0, 0, 255]);
  return new Uint8Array([
    ...png.subarray(0, 8),
    ...buildPngChunk("IHDR", header),
    ...png.subarray(8 + 25),
  ]);
}

/** 画像処理の Worker（`canshi-image`）の代わり */
const processor =
  vi.fn<(url: string, init: RequestInit) => Promise<Response>>();
const env = {
  IMAGE_PROCESSOR: { fetch: processor },
} as unknown as ImageProcessorEnv;

beforeEach(() => {
  processor.mockReset();
  processor.mockImplementation(async () => new Response(jpegOf(800, 800)));
  vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => {
  vi.restoreAllMocks();
});

describe("toCatalogImage", () => {
  it("画像処理の Worker で正方形にした JPEG と、その一辺を返す", async () => {
    const image = await toCatalogImage(pngOf(4000, 3000), env);

    expect(processor).toHaveBeenCalledTimes(1);
    expect(processor.mock.calls[0][0]).toMatch(/\/square\?orientation=1$/);
    expect(image).toEqual({ bytes: jpegOf(800, 800), size: 800 });
  });

  it("EXIF の Orientation を渡す", async () => {
    const png = solidPng(1, 1, [255, 0, 0, 255]);
    // IHDR（先頭の 8 + 25 バイト）の後ろに EXIF を足す
    const rotated = new Uint8Array([
      ...png.subarray(0, 33),
      ...buildPngChunk("eXIf", buildMinimalExifTiff(6)),
      ...png.subarray(33),
    ]);
    await toCatalogImage(rotated, env);
    expect(processor.mock.calls[0][0]).toMatch(/\?orientation=6$/);
  });

  it("HEIC は、向きや画素数を確かめずにそのまま渡す", async () => {
    const heic = new TextEncoder().encode("\0\0\0\x18ftypheic\0\0\0\0mif1heic");
    await toCatalogImage(heic, env);
    expect(processor.mock.calls[0][0]).toMatch(/\/square\?orientation=1$/);
    expect(processor.mock.calls[0][1].body).toEqual(heic);
  });

  it("画像でない・画素数が多すぎる画像は、渡す前に断る", async () => {
    await expect(
      toCatalogImage(new TextEncoder().encode("not an image"), env),
    ).rejects.toThrow("対応していない形式です");
    await expect(toCatalogImage(pngOf(10_000, 5_001), env)).rejects.toThrow(
      "画素数を 50 百万画素以下",
    );
    expect(processor).not.toHaveBeenCalled();
  });

  it("壊れた画像は、読み込めないと断る", async () => {
    processor.mockImplementation(async () =>
      Response.json({ error: { code: "invalid_image" } }, { status: 422 }),
    );
    await expect(toCatalogImage(pngOf(10, 10), env)).rejects.toThrow(
      "画像を読み込めませんでした",
    );
  });

  it.each([
    [
      "混んでいる",
      async () => Response.json({ error: { code: "busy" } }, { status: 503 }),
    ],
    [
      "つながらない",
      async () => {
        throw new Error("接続が切れた");
      },
    ],
  ])(
    "画像処理の Worker が %s ときは、やり直せるとわかるように断る",
    async (_, reply) => {
      processor.mockImplementation(reply);
      await expect(toCatalogImage(pngOf(10, 10), env)).rejects.toMatchObject({
        status: 503,
        message: expect.stringContaining("時間をおいて"),
      });
    },
  );
});
