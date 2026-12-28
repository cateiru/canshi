import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { ErrorView } from "./ErrorView";

describe("ErrorView", () => {
  it("見出し・説明・操作をページの主な内容（main）として表示する", () => {
    render(
      <ErrorView
        code="404"
        title="ページが見つかりません"
        description="ページが移動・削除された可能性があります。"
        actions={<a href="/">トップページへ戻る</a>}
      />,
    );

    const main = screen.getByRole("main");
    expect(
      screen.getByRole("heading", { level: 1, name: "ページが見つかりません" }),
    ).toBeInTheDocument();
    expect(main).toHaveTextContent(
      "ページが移動・削除された可能性があります。",
    );
    expect(
      screen.getByRole("link", { name: "トップページへ戻る" }),
    ).toHaveAttribute("href", "/");
  });

  it("数字のイラストは読み上げない", () => {
    const { container } = render(
      <ErrorView code="500" title="エラー" description="説明" actions={null} />,
    );

    expect(container.querySelector("svg")).toHaveAttribute(
      "aria-hidden",
      "true",
    );
  });

  it("エラー ID を渡したときだけ表示する", () => {
    const { rerender } = render(
      <ErrorView code="500" title="エラー" description="説明" actions={null} />,
    );
    expect(screen.queryByText(/エラー ID/)).not.toBeInTheDocument();

    rerender(
      <ErrorView
        code="500"
        title="エラー"
        description="説明"
        errorId="abc123"
        actions={null}
      />,
    );
    expect(screen.getByText("abc123")).toBeInTheDocument();
  });
});
