import { describe, expect, it } from "vitest";
import { formatLegalDate, legalSectionHeading } from "./document";

describe("legalSectionHeading", () => {
  it("規約は「第 N 条（見出し）」にする", () => {
    expect(legalSectionHeading("article", 0, "本規約への同意")).toBe(
      "第1条（本規約への同意）",
    );
  });

  it("ポリシーは「N. 見出し」にする", () => {
    expect(legalSectionHeading("section", 2, "利用目的")).toBe("3. 利用目的");
  });
});

describe("formatLegalDate", () => {
  it("YYYY-MM-DD を「YYYY年M月D日」にする", () => {
    expect(formatLegalDate("2026-01-05")).toBe("2026年1月5日");
  });
});
