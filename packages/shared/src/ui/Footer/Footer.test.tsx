import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Footer } from "./Footer";

describe("Footer", () => {
  it("バージョン表記が更新情報ページへのリンクになっている", () => {
    render(<Footer version="1.2.3" />);

    expect(screen.getByRole("link", { name: "v1.2.3" })).toHaveAttribute(
      "href",
      "/release-notes",
    );
  });

  it("cateiru.com へのリンク付きコピーライトを表示する", () => {
    render(<Footer version="1.2.3" />);

    expect(screen.getByText("© 2026", { exact: false })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "cateiru" })).toHaveAttribute(
      "href",
      "https://cateiru.com",
    );
  });

  it("渡したリンクを、フッターのナビゲーションに並べる", () => {
    render(
      <Footer
        version="1.2.3"
        links={[
          { label: "利用規約", href: "/terms" },
          { label: "プライバシーポリシー", href: "/privacy" },
        ]}
      />,
    );

    const nav = screen.getByRole("navigation", { name: "フッター" });
    expect(
      within(nav)
        .getAllByRole("link")
        .map((link) => [link.textContent, link.getAttribute("href")]),
    ).toEqual([
      ["利用規約", "/terms"],
      ["プライバシーポリシー", "/privacy"],
    ]);
  });

  it("リンクを渡さないときは、ナビゲーションを出さない", () => {
    render(<Footer version="1.2.3" />);

    expect(screen.queryByRole("navigation")).not.toBeInTheDocument();
  });
});
