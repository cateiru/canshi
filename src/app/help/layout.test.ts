import { describe, expect, it } from "vitest";
import { metadata } from "./layout";

describe("ヘルプのレイアウトの metadata", () => {
  it("一覧・すべての記事で、クエリを除いたそのページの URL を canonical にする", () => {
    expect(metadata.alternates).toEqual({ canonical: "./" });
  });
});
