import { Fragment } from "react";
import { describe, expect, it } from "vitest";
import { renderWithRouter } from "@/features/navigation/testing/renderWithRouter";
import { listReleaseNotes } from "@/features/release-notes/data";
import {
  formatLegalDate,
  hasItems,
  type LegalSection,
  type LegalText,
  revised,
  revisedTexts,
  revisionRuns,
} from "./document";
import { PRIVACY_SECTIONS } from "./privacy";
import { PRIVACY_AMENDMENTS } from "./privacyAmendments";
import { TERMS_ARTICLES } from "./terms";
import { TERMS_AMENDMENTS } from "./termsAmendments";

type Side = "before" | "after";

function textHtml(text: LegalText, side: Side) {
  const { container, unmount } = renderWithRouter(
    revisionRuns(text, side).map(({ content }, index) => (
      // biome-ignore lint/suspicious/noArrayIndexKey: 固定の文の並び
      <Fragment key={index}>{content}</Fragment>
    )),
  );
  const html = container.innerHTML;
  unmount();
  return html;
}

/** 改定前・改定後の全文（節ごとの文の一覧） */
function fullText(sections: LegalSection[], side: Side) {
  return sections.map(({ id, title, clauses }) => [
    id,
    title,
    ...clauses
      .flatMap((clause) =>
        hasItems(clause)
          ? [
              textHtml(clause.lead, side),
              ...clause.items.map((item) => textHtml(item, side)),
            ]
          : [textHtml(clause, side)],
      )
      .filter((html) => html !== ""),
  ]);
}

describe("fullText", () => {
  it("改定前・改定後の全文を復元する", () => {
    const sections: LegalSection[] = [
      {
        id: "id",
        title: "節",
        clauses: [
          revised("同じ", { removed: "前" }, { added: "後" }),
          { lead: "文", items: [revised({ added: "足した号" })] },
        ],
      },
    ];
    expect(fullText(sections, "before")).toEqual([
      ["id", "節", "同じ前", "文"],
    ]);
    expect(fullText(sections, "after")).toEqual([
      ["id", "節", "同じ後", "文", "足した号"],
    ]);
  });
});

describe.each([
  {
    documentTitle: "利用規約",
    amendments: TERMS_AMENDMENTS,
    current: TERMS_ARTICLES,
  },
  {
    documentTitle: "プライバシーポリシー",
    amendments: PRIVACY_AMENDMENTS,
    current: PRIVACY_SECTIONS,
  },
])("$documentTitle の改定", ({ documentTitle, amendments, current }) => {
  it("適用を始める日の新しい順に並べ、最後の改定は今の本文にする", () => {
    const dates = amendments.map(({ effectiveOn }) => effectiveOn);
    expect(dates).toEqual([...new Set(dates)].sort().reverse());
    expect(amendments[0].sections).toBe(current);
  });

  it("どの改定にも、変わった文がある", () => {
    for (const { sections } of amendments) {
      expect(sections.flatMap(revisedTexts).length).toBeGreaterThan(0);
    }
  });

  // 印を付け忘れた変更や、前の改定から外し忘れた印があると食い違う
  it("改定前の文は、1 つ前の改定の後の文と同じ", () => {
    for (const [index, older] of amendments.slice(1).entries()) {
      const newer = amendments[index];
      expect(fullText(newer.sections, "before")).toEqual(
        fullText(older.sections, "after"),
      );
    }
  });

  it("適用を始める日を、その日より前の更新情報でお知らせしている", () => {
    for (const { effectiveOn } of amendments) {
      const notice = listReleaseNotes().find(
        (note) =>
          note.title.includes(`${documentTitle}の改定`) &&
          note.items.some((item) =>
            item.includes(formatLegalDate(effectiveOn)),
          ),
      );

      expect(notice).toBeDefined();
      expect(notice?.date && notice.date < effectiveOn).toBe(true);
    }
  });
});
