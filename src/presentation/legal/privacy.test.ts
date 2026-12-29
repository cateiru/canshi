import { describe, expect, it } from "vitest";
import { PRIVACY_SECTIONS } from "./privacy";

describe("PRIVACY_SECTIONS", () => {
  it("節の ID はページ内リンクに使うため重ならない", () => {
    const ids = PRIVACY_SECTIONS.map((section) => section.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("どの節にも項が 1 つ以上ある", () => {
    for (const section of PRIVACY_SECTIONS) {
      expect(section.clauses.length).toBeGreaterThan(0);
    }
  });
});
