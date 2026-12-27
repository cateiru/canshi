import { screen, within } from "@testing-library/react";
import { LuFileText } from "react-icons/lu";
import { beforeEach, describe, expect, it } from "vitest";
import { renderWithRouter } from "@/features/navigation/testing/renderWithRouter";
import { type LegalAmendment, type LegalSection, revised } from "./document";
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

const AMENDMENTS: LegalAmendment[] = [
  { effectiveOn: "2026-03-03", summary: ["新しい改定"], sections: SECTIONS },
  { effectiveOn: "2026-02-02", summary: ["途中の改定"], sections: SECTIONS },
  { effectiveOn: "2026-01-01", summary: ["古い改定"], sections: SECTIONS },
];

function renderView(amendments: LegalAmendment[], index: number) {
  renderWithRouter(
    <LegalChangesView
      documentTitle="規約"
      documentHref="/document"
      icon={LuFileText}
      numbering="section"
      amendments={amendments}
      amendment={amendments[index]}
      getHref={({ effectiveOn }) => `/document/changes/${effectiveOn}`}
      callbackUrl="/"
    />,
  );
}

describe("LegalChangesView の差分", () => {
  beforeEach(() => renderView(AMENDMENTS, 0));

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

describe("LegalChangesView の前後の改定への移動", () => {
  function navLinks() {
    const nav = screen.getByRole("navigation", { name: "表示する改定" });
    return within(nav)
      .queryAllByRole("link")
      .map((link) => [link.textContent, link.getAttribute("href")]);
  }

  it("途中の改定では、前（古い）と次（新しい）の改定へ移動できる", () => {
    renderView(AMENDMENTS, 1);

    expect(screen.getByText("途中の改定")).toBeInTheDocument();
    expect(navLinks()).toEqual([
      ["前の改定", "/document/changes/2026-01-01"],
      ["次の改定", "/document/changes/2026-03-03"],
    ]);
  });

  it("最後の改定では、次の改定へのリンクを出さない", () => {
    renderView(AMENDMENTS, 0);
    expect(navLinks()).toEqual([["前の改定", "/document/changes/2026-02-02"]]);
  });

  it("最初の改定では、前の改定へのリンクを出さない", () => {
    renderView(AMENDMENTS, 2);
    expect(navLinks()).toEqual([["次の改定", "/document/changes/2026-02-02"]]);
  });

  it("改定が 1 つだけのときは、日付だけを出す", () => {
    renderView(AMENDMENTS.slice(0, 1), 0);

    expect(navLinks()).toEqual([]);
    expect(
      screen.getByRole("navigation", { name: "表示する改定" }),
    ).toHaveTextContent(/^2026年3月3日$/);
  });
});
