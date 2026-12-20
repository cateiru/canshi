import { describe, expect, it } from "vitest";
import { listReleaseNotes } from "@/features/release-notes/data";
import { formatLegalDate } from "./document";
import { PRIVACY_AMENDMENT, PRIVACY_SECTIONS } from "./privacy";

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

describe("PRIVACY_AMENDMENT", () => {
  it("適用を始める日を、その日より前の更新情報でお知らせしている", () => {
    const { effectiveOn } = PRIVACY_AMENDMENT;
    const notice = listReleaseNotes().find(
      (note) =>
        note.title.includes("プライバシーポリシーの改定") &&
        note.items.some((item) => item.includes(formatLegalDate(effectiveOn))),
    );

    expect(notice).toBeDefined();
    expect(notice?.date && notice.date < effectiveOn).toBe(true);
  });
});
