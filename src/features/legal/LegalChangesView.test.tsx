import { render, screen, within } from "@testing-library/react";
import { LuFileText } from "react-icons/lu";
import { beforeEach, describe, expect, it } from "vitest";
import { type LegalSection, revised } from "./document";
import { LegalChangesView } from "./LegalChangesView";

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

describe("LegalChangesView", () => {
  beforeEach(() => {
    render(
      <LegalChangesView
        documentTitle="規約"
        documentHref="/document"
        icon={LuFileText}
        sections={SECTIONS}
        numbering="section"
        amendment={{
          effectiveOn: "2026-01-02",
          summary: ["要約"],
          changesPath: "/document/changes",
        }}
      />,
    );
  });

  function diffLines() {
    return within(
      screen.getByRole("region", { name: "2. 変わる節" }),
    ).getAllByRole("listitem");
  }

  it("変わった文だけを、改定前・改定後の順に並べる", () => {
    expect(diffLines().map((line) => line.textContent)).toEqual([
      "−改定前：ログインの番号を送る",
      "＋改定後：ログインのコードを送る",
      "＋改定後：足した号",
      "−改定前：消した号",
    ]);
  });

  it("変わった語句だけを del・ins にする", () => {
    const [before, after] = diffLines();
    expect(within(before).getByRole("deletion")).toHaveTextContent(/^番号$/);
    expect(within(after).getByRole("insertion")).toHaveTextContent(/^コード$/);
  });

  it("変わった節だけを、本文と同じ番号の見出しで出す", () => {
    expect(
      screen
        .getAllByRole("heading", { level: 2 })
        .map((heading) => heading.textContent),
    ).toEqual(["2. 変わる節"]);
  });
});
