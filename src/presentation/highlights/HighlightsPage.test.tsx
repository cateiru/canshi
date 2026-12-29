import { render, screen } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router";
import { describe, expect, it, vi } from "vitest";
import { HighlightsPage } from "./HighlightsPage";
import type { HighlightCardFieldsFragment } from "./highlights.generated";

const cat = vi.hoisted(() => ({
  id: "cat-1",
  name: "たま",
  highlights: [] as unknown[],
}));
vi.mock("@/presentation/graphql/client/useGraphqlQuery", () => ({
  useGraphqlQuery: () => ({ status: "success", data: { cat } }),
}));

const highlight = (text: string): HighlightCardFieldsFragment => ({
  kind: text,
  recordTypes: ["SHAMPOO"],
  text,
  chart: null,
});

function renderPage(highlights: HighlightCardFieldsFragment[]) {
  cat.highlights = highlights;
  const router = createMemoryRouter([
    { path: "/", element: <HighlightsPage catId="cat-1" /> },
  ]);
  return render(<RouterProvider router={router} />);
}

describe("HighlightsPage", () => {
  it("まとまりで分けずに、読んだ順のまま 1 つの一覧に並べる", () => {
    renderPage(["気になる", "違い", "予定", "習慣", "変化なし"].map(highlight));

    expect(screen.getAllByRole("heading")).toHaveLength(1);
    expect(screen.getAllByRole("list")).toHaveLength(2); // パンくずと、カードの一覧
    expect(
      screen
        .getAllByRole("article")
        .map((article) => article.querySelector("a")?.textContent),
    ).toEqual(["気になる", "違い", "予定", "習慣", "変化なし"]);
  });

  it("1 件もなければ、ないことを伝える", () => {
    renderPage([]);

    expect(screen.queryByRole("article")).toBeNull();
    expect(
      screen.getByText("表示できるハイライトがありません。"),
    ).toBeInTheDocument();
  });
});
