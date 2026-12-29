import { render, screen, waitFor } from "@testing-library/react";
import { createMemoryRouter } from "react-router";
import { RouterProvider } from "react-router/dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { notFound } from "@/presentation/navigation/router";
import PageBoundary, { ErrorBoundary } from "./PageBoundary";

function renderPage(Page: () => never) {
  const router = createMemoryRouter([
    {
      element: <PageBoundary />,
      errorElement: <ErrorBoundary />,
      children: [{ path: "/", element: <Page /> }],
    },
  ]);
  render(<RouterProvider router={router} />);
}

function Broken(): never {
  throw new Error("boom");
}

beforeEach(() => {
  vi.spyOn(console, "error").mockImplementation(() => {});
});

describe("ページの表示中のエラー", () => {
  it("notFound() を呼んだページは、404 の表示にする", async () => {
    renderPage(notFound);

    expect(
      await screen.findByRole("heading", { name: "ページが見つかりません" }),
    ).toBeInTheDocument();
    await waitFor(() =>
      expect(document.title).toBe("ページが見つかりません | CANSHI"),
    );
  });

  it("予期しないエラーは、エラーの表示にする", async () => {
    renderPage(Broken);

    expect(
      await screen.findByRole("heading", { name: "エラーが発生しました" }),
    ).toBeInTheDocument();
    expect(document.title).toBe("エラーが発生しました | CANSHI");
  });
});
