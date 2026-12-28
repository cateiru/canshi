import { screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { renderWithRouter } from "@/features/navigation/testing/renderWithRouter";
import { LoginView } from "./LoginView";

describe("LoginView", () => {
  it.each([
    ["Auth0 でのログイン", false],
    ["開発用のログイン", true],
  ])(
    "%sでも、利用規約・プライバシーポリシーへの同意の文とリンクを出す",
    (_, developmentLogin) => {
      renderWithRouter(
        <LoginView callbackUrl="/" developmentLogin={developmentLogin} />,
      );

      expect(screen.getByText(/ログイン・新規登録すると、/)).toHaveTextContent(
        "ログイン・新規登録すると、利用規約とプライバシーポリシーに同意したものとみなします。",
      );
      expect(screen.getByRole("link", { name: "利用規約" })).toHaveAttribute(
        "href",
        "/terms",
      );
      expect(
        screen.getByRole("link", { name: "プライバシーポリシー" }),
      ).toHaveAttribute("href", "/privacy");
    },
  );

  it("利用規約・プライバシーポリシーへのリンクに、ログイン後の遷移先を引き継ぐ", () => {
    renderWithRouter(
      <LoginView callbackUrl="/cats" developmentLogin={false} />,
    );

    expect(screen.getByRole("link", { name: "利用規約" })).toHaveAttribute(
      "href",
      "/terms?callbackUrl=%2Fcats",
    );
    expect(
      screen.getByRole("link", { name: "プライバシーポリシー" }),
    ).toHaveAttribute("href", "/privacy?callbackUrl=%2Fcats");
  });
});
