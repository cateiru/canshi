import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { type LegalSection, revised } from "./document";
import { LegalDiff } from "./LegalDiff";

const SECTIONS: LegalSection[] = [
  { id: "same", title: "変わらない節", clauses: ["変わらない文"] },
  {
    id: "changed",
    title: "変わる節",
    clauses: [
      "変わらない項",
      revised("ログインの", { removed: "番号" }, { added: "コード" }, "を送る"),
      {
        lead: "次のとおり。",
        items: [
          "変わらない号",
          revised({ added: "足した号" }),
          revised({ removed: "消した号" }),
        ],
      },
    ],
  },
];

function diffLines() {
  return screen.getAllByRole("listitem", { hidden: true });
}

describe("LegalDiff", () => {
  it("変わった文だけを、改定前・改定後の順に並べる", () => {
    render(<LegalDiff sections={SECTIONS} numbering="section" />);

    expect(diffLines().map((line) => line.textContent)).toEqual([
      "−改定前：ログインの番号を送る",
      "＋改定後：ログインのコードを送る",
      "＋改定後：足した号",
      "−改定前：消した号",
    ]);
  });

  it("変わった語句だけを del・ins にする", () => {
    render(<LegalDiff sections={SECTIONS} numbering="section" />);

    const [before, after] = diffLines();
    expect(
      within(before).getByRole("deletion", { hidden: true }),
    ).toHaveTextContent(/^番号$/);
    expect(
      within(after).getByRole("insertion", { hidden: true }),
    ).toHaveTextContent(/^コード$/);
  });

  it("変わった節だけを、本文と同じ番号の見出しで出し、本文の節へ移動できる", () => {
    render(<LegalDiff sections={SECTIONS} numbering="section" />);

    const links = screen.getAllByRole("link", { hidden: true });
    expect(links.map((link) => link.textContent)).toEqual(["2. 変わる節"]);
    expect(links[0]).toHaveAttribute("href", "#changed");
  });
});
