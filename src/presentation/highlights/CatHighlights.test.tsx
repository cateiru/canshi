import { fireEvent, render, screen } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router";
import { describe, expect, it, vi } from "vitest";
import type { GraphqlQueryResult } from "@/presentation/graphql/client/useGraphqlQuery";
import { CatHighlights } from "./CatHighlights";
import type {
  CatHighlightsQuery,
  HighlightCardFieldsFragment,
} from "./highlights.generated";

const reload = async () => {};

function renderHighlights(query: GraphqlQueryResult<CatHighlightsQuery>) {
  const router = createMemoryRouter([
    { path: "/", element: <CatHighlights catId="cat-1" query={query} /> },
  ]);
  return render(<RouterProvider router={router} />);
}

/** `count` 件のハイライトを読んだことにする */
function success(count: number): GraphqlQueryResult<CatHighlightsQuery> {
  const highlights = Array.from(
    { length: count },
    (_, index): HighlightCardFieldsFragment => ({
      kind: `kind-${index + 1}`,
      group: "HABIT",
      recordTypes: ["SHAMPOO"],
      text: `ハイライト${index + 1}`,
      chart: null,
    }),
  );
  return {
    status: "success",
    data: { cat: { id: "cat-1", highlights } },
    variables: undefined,
    isPrevious: false,
    reload,
  };
}

const shownTexts = () =>
  screen
    .getAllByRole("link", { name: /^ハイライト\d$/ })
    .map(({ textContent }) => textContent);

describe("CatHighlights", () => {
  it("残りがあれば、先頭の 3 件と、すべてを見るページへのリンクを出す", () => {
    renderHighlights(success(4));

    expect(
      screen.getByRole("region", { name: "ハイライト" }),
    ).toBeInTheDocument();
    expect(shownTexts()).toEqual(["ハイライト1", "ハイライト2", "ハイライト3"]);
    expect(screen.getByRole("link", { name: "もっと見る" })).toHaveAttribute(
      "href",
      "/cats/cat-1/highlights",
    );
  });

  it("残りがなければ、「もっと見る」を出さない", () => {
    renderHighlights(success(3));

    expect(shownTexts()).toHaveLength(3);
    expect(screen.queryByRole("link", { name: "もっと見る" })).toBeNull();
  });

  it("1 件もなければ、見出しごと出さない", () => {
    const { container } = renderHighlights(success(0));

    expect(container).toBeEmptyDOMElement();
  });

  it("読んでいるあいだは、見出しを出さない", () => {
    renderHighlights({ status: "loading", reload });

    expect(screen.queryByRole("heading")).toBeNull();
    expect(screen.getByRole("status")).toHaveTextContent("読み込んでいます");
  });

  it("読めなかったときは、エラーを出し、もう一度読み込める", () => {
    const retry = vi.fn();
    renderHighlights({
      status: "error",
      code: "NETWORK_ERROR",
      message: "通信できませんでした",
      retry,
      reload,
    });

    expect(
      screen.getByRole("region", { name: "ハイライト" }),
    ).toHaveTextContent("通信できませんでした");
    fireEvent.click(screen.getByRole("button", { name: "もう一度読み込む" }));
    expect(retry).toHaveBeenCalledOnce();
  });
});
