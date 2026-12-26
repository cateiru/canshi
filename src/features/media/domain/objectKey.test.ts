import { describe, expect, it } from "vitest";
import {
  buildObjectKey,
  buildPendingObjectKey,
  buildRecordPrefix,
  mediaObjectKeysOf,
  thumbnailObjectKeyOf,
} from "./objectKey";

describe("objectKey", () => {
  it("元データ・サムネイルのキーを生成する", () => {
    expect(buildObjectKey("poop_record", "rec-1", "asset-1")).toBe(
      "poop_record/rec-1/asset-1",
    );
    expect(thumbnailObjectKeyOf("poop_record/rec-1/asset-1")).toBe(
      "poop_record/rec-1/asset-1.thumb.webp",
    );
    expect(buildRecordPrefix("poop_record", "rec-1")).toBe(
      "poop_record/rec-1/",
    );
  });

  it("スラッシュや空白を含むセグメントは拒否する", () => {
    expect(() => buildObjectKey("poop/record", "rec-1", "asset-1")).toThrow();
    expect(() => buildObjectKey("poop_record", "../x", "asset-1")).toThrow();
    expect(() => buildObjectKey("poop_record", "rec-1", "")).toThrow();
  });

  it("下書きのキーを生成する", () => {
    expect(buildPendingObjectKey("asset-1")).toBe("pending/asset-1");
    expect(() => buildPendingObjectKey("../x")).toThrow();
  });

  it("削除するキーには、まだ作れていないサムネイルと、動画の 1 場面も含める", () => {
    const objectKey = "pending/asset-1";
    const keys = [objectKey, `${objectKey}.thumb.webp`, `${objectKey}.frame`];
    expect(mediaObjectKeysOf({ objectKey, thumbnailObjectKey: null })).toEqual(
      keys,
    );
    expect(
      mediaObjectKeysOf({
        objectKey,
        thumbnailObjectKey: `${objectKey}.thumb.webp`,
      }),
    ).toEqual(keys);
  });
});
