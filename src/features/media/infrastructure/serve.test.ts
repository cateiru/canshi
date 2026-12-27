import { describe, expect, it, vi } from "vitest";
import {
  parseConditionalHeaders,
  parseRangeHeader,
  resolveRange,
  serveThumbnail,
} from "./serve";

/** R2 にあるファイル（キーと中身） */
const objects = new Map<string, string>();

vi.mock("@opennextjs/cloudflare", () => ({
  getCloudflareContext: () => ({
    env: {
      MEDIA_BUCKET: {
        get: async (key: string) => {
          const body = objects.get(key);
          return body === undefined
            ? null
            : {
                body,
                size: body.length,
                httpEtag: `"${key}"`,
                httpMetadata: { contentType: "image/jpeg" },
              };
        },
      },
    },
  }),
}));

describe("serveThumbnail", () => {
  const request = new Request("https://example.com/media/a/thumbnail");
  const video = {
    objectKey: "pending/a",
    thumbnailObjectKey: null,
    mimeType: "video/mp4",
  };

  function store(entries: Record<string, string>) {
    objects.clear();
    for (const [key, body] of Object.entries(entries)) {
      objects.set(key, body);
    }
  }

  it("サムネイルがあれば、長くキャッシュできる形で返す", async () => {
    store({ "pending/a": "元", "pending/a.thumb.webp": "小" });
    const response = await serveThumbnail(request, {
      ...video,
      mimeType: "image/png",
      thumbnailObjectKey: "pending/a.thumb.webp",
    });
    expect(await response.text()).toBe("小");
    expect(response.headers.get("Content-Type")).toBe("image/webp");
    expect(response.headers.get("Cache-Control")).toContain("immutable");
  });

  it("まだなければ、元の画像・動画の 1 場面を、長くキャッシュさせずに返す", async () => {
    store({ "pending/a": "元", "pending/a.frame": "場面" });
    const image = await serveThumbnail(request, {
      ...video,
      mimeType: "image/png",
    });
    expect(await image.text()).toBe("元");
    expect(image.headers.get("Cache-Control")).toBe("private, no-cache");

    const frame = await serveThumbnail(request, video);
    expect(await frame.text()).toBe("場面");
    expect(frame.headers.get("Content-Type")).toBe("image/jpeg");
    expect(frame.headers.get("Cache-Control")).toBe("private, no-cache");
  });

  it("行を読んだ後にサムネイルができて 1 場面が消えていたら、サムネイルを返す", async () => {
    store({ "pending/a": "動画", "pending/a.thumb.webp": "小" });
    const response = await serveThumbnail(request, video);
    expect(response.status).toBe(200);
    expect(await response.text()).toBe("小");
    expect(response.headers.get("Content-Type")).toBe("image/webp");
  });

  it("動画の 1 場面もサムネイルもなければ 404", async () => {
    store({ "pending/a": "動画" });
    expect((await serveThumbnail(request, video)).status).toBe(404);
  });
});

describe("parseRangeHeader", () => {
  it("start-end / start- / -suffix を R2Range に変換する", () => {
    expect(parseRangeHeader("bytes=0-99")).toEqual({ offset: 0, length: 100 });
    expect(parseRangeHeader("bytes=500-")).toEqual({ offset: 500 });
    expect(parseRangeHeader("bytes=-50")).toEqual({ suffix: 50 });
  });

  it("不正・未対応の指定は null（全体を返す）", () => {
    expect(parseRangeHeader(null)).toBeNull();
    expect(parseRangeHeader("bytes=-")).toBeNull();
    expect(parseRangeHeader("bytes=10-5")).toBeNull();
    expect(parseRangeHeader("bytes=0-1,5-9")).toBeNull();
    expect(parseRangeHeader("items=0-1")).toBeNull();
  });
});

describe("parseConditionalHeaders", () => {
  it("ETag の引用符・弱い比較の接頭辞を取り除き、先頭の 1 件を使う", () => {
    const headers = new Headers({
      "if-none-match": 'W/"abc", "def"',
      "if-match": '"ghi"',
    });
    expect(parseConditionalHeaders(headers)).toEqual({
      etagDoesNotMatch: "abc",
      etagMatches: "ghi",
    });
  });

  it("日付ヘッダを Date に変換し、条件がなければ null", () => {
    const headers = new Headers({
      "if-modified-since": "Wed, 21 Oct 2015 07:28:00 GMT",
    });
    expect(parseConditionalHeaders(headers)).toEqual({
      uploadedAfter: new Date("2015-10-21T07:28:00.000Z"),
    });
    expect(parseConditionalHeaders(new Headers())).toBeNull();
    expect(
      parseConditionalHeaders(new Headers({ "if-none-match": "*" })),
    ).toBeNull();
  });
});

describe("resolveRange", () => {
  it("要求した Range をサイズに合わせて offset・length に解決する", () => {
    expect(resolveRange({ offset: 0, length: 100 }, 1000)).toEqual({
      offset: 0,
      length: 100,
    });
    expect(resolveRange({ offset: 900 }, 1000)).toEqual({
      offset: 900,
      length: 100,
    });
    expect(resolveRange({ suffix: 50 }, 1000)).toEqual({
      offset: 950,
      length: 50,
    });
    // 末尾を超える要求はサイズで切り詰める
    expect(resolveRange({ offset: 990, length: 100 }, 1000)).toEqual({
      offset: 990,
      length: 10,
    });
    expect(resolveRange({ suffix: 5000 }, 1000)).toEqual({
      offset: 0,
      length: 1000,
    });
  });
});
