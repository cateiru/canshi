import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { AppErrorBoundary } from "./AppErrorBoundary";
import { ServerErrorView } from "./ServerErrorView";

describe("ServerErrorView", () => {
  it("見出しとトップページへのリンクを表示する", () => {
    render(<ServerErrorView />);
    expect(
      screen.getByRole("heading", { name: "エラーが発生しました" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: "トップページへ戻る" }),
    ).toHaveAttribute("href", "/");
  });

  it("「もう一度読み込む」で、ページごと読み直す", () => {
    const reload = vi.fn();
    vi.stubGlobal("location", { ...window.location, reload });
    render(<ServerErrorView />);
    fireEvent.click(screen.getByRole("button", { name: "もう一度読み込む" }));
    expect(reload).toHaveBeenCalledOnce();
    vi.unstubAllGlobals();
  });
});

function Broken(): never {
  throw new Error("boom");
}

describe("AppErrorBoundary", () => {
  it("中の表示でエラーが起きたら、エラーの表示に替える", () => {
    vi.spyOn(console, "error").mockImplementation(() => {});

    render(
      <AppErrorBoundary>
        <Broken />
      </AppErrorBoundary>,
    );

    expect(
      screen.getByRole("heading", { name: "エラーが発生しました" }),
    ).toBeInTheDocument();
  });
});
