import { describe, expect, it } from "vitest";
import { metadata } from "./layout";

describe("ルートのレイアウトの metadata", () => {
  it("共有画像・canonical の URL は、本番の公開 URL から作る", () => {
    expect(metadata.metadataBase?.toString()).toBe("https://canshi.app/");
    expect(metadata.twitter).toEqual({ card: "summary_large_image" });
  });

  it("各ページの title に「 | CANSHI」を付け、title のないページは「CANSHI」にする", () => {
    expect(metadata.title).toEqual({
      default: "CANSHI",
      template: "%s | CANSHI",
    });
  });
});
