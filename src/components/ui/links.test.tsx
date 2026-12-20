import { render, screen, within } from "@testing-library/react";
import { useSearchParams } from "next/navigation";
import { describe, expect, it, vi } from "vitest";
import packageJson from "../../../package.json";
import { Breadcrumb, ButtonLink, Footer } from ".";

vi.mock("next/navigation", async (importOriginal) => ({
  ...(await importOriginal<typeof import("next/navigation")>()),
  useSearchParams: vi.fn(() => null),
}));

describe("Next.js のリンクを差し込んだコンポーネント", () => {
  it("ButtonLink は next/link でリンクを描く", () => {
    render(<ButtonLink href="/cats">ねこ</ButtonLink>);

    expect(screen.getByRole("link", { name: "ねこ" })).toHaveAttribute(
      "href",
      "/cats",
    );
  });

  it("Breadcrumb の replace を属性として出さない（next/link が扱う）", () => {
    render(
      <Breadcrumb
        items={[
          { label: "戻る", href: "/cats", replace: true },
          { label: "今" },
        ]}
      />,
    );

    expect(screen.getByRole("link", { name: "戻る" })).not.toHaveAttribute(
      "replace",
    );
  });

  it("Footer はこのアプリのバージョンを更新情報ページへのリンクで表示する", () => {
    render(<Footer />);

    expect(
      screen.getByRole("link", { name: `v${packageJson.version}` }),
    ).toHaveAttribute("href", "/release-notes");
  });

  it("Footer に利用規約・プライバシーポリシー・ヘルプへのリンクを並べる", () => {
    render(<Footer />);

    const nav = screen.getByRole("navigation", { name: "フッター" });
    expect(
      within(nav)
        .getAllByRole("link")
        .map((link) => [link.textContent, link.getAttribute("href")]),
    ).toEqual([
      ["利用規約", "/terms"],
      ["プライバシーポリシー", "/privacy"],
      ["ヘルプ", "/help"],
    ]);
  });

  it("Footer の利用規約・プライバシーポリシーへのリンクは、ログイン後の遷移先を引き継ぐ", () => {
    vi.mocked(useSearchParams).mockReturnValue(
      new URLSearchParams(
        "callbackUrl=%2Fnotifications",
      ) as unknown as ReturnType<typeof useSearchParams>,
    );
    render(<Footer />);

    const nav = screen.getByRole("navigation", { name: "フッター" });
    expect(within(nav).getByRole("link", { name: "利用規約" })).toHaveAttribute(
      "href",
      "/terms?callbackUrl=%2Fnotifications",
    );
    expect(
      within(nav).getByRole("link", { name: "プライバシーポリシー" }),
    ).toHaveAttribute("href", "/privacy?callbackUrl=%2Fnotifications");
    // ヘルプからログイン画面へ戻る導線はないので、遷移先は付けない
    expect(within(nav).getByRole("link", { name: "ヘルプ" })).toHaveAttribute(
      "href",
      "/help",
    );
    // 更新情報はログインが必要なページなので、遷移先は付けない
    expect(
      screen.getByRole("link", { name: `v${packageJson.version}` }),
    ).toHaveAttribute("href", "/release-notes");
  });
});
