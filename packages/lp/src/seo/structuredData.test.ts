import { describe, expect, it } from "vitest";
import {
  serializeStructuredData,
  websiteStructuredData,
} from "./structuredData";

describe("websiteStructuredData", () => {
  it("LP のトップページの URL とサイト名の WebSite にする", () => {
    expect(websiteStructuredData()).toEqual({
      "@context": "https://schema.org",
      "@type": "WebSite",
      name: "CANSHI",
      alternateName: "キャンシ",
      url: "https://about.canshi.app/",
      inLanguage: "ja",
    });
  });
});

describe("serializeStructuredData", () => {
  it("script 要素を閉じないよう < をエスケープし、JSON としては元の値に戻る", () => {
    const data = { name: "</script><script>alert(1)</script>" };

    const serialized = serializeStructuredData(data);

    expect(serialized).not.toContain("<");
    expect(JSON.parse(serialized)).toEqual(data);
  });
});
