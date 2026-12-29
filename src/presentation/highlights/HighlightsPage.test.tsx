import { render, screen, within } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router";
import { describe, expect, it, vi } from "vitest";
import { HighlightsPage } from "./HighlightsPage";
import type {
  HighlightCardFieldsFragment,
  HighlightGroup,
} from "./highlights.generated";

const cat = vi.hoisted(() => ({
  id: "cat-1",
  name: "たま",
  highlights: [] as unknown[],
}));
vi.mock("@/presentation/graphql/client/useGraphqlQuery", () => ({
  useGraphqlQuery: () => ({ status: "success", data: { cat } }),
}));

const highlight = (
  text: string,
  group: HighlightGroup,
): HighlightCardFieldsFragment => ({
  kind: text,
  group,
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

/** 見出しと、その中のカードの文 */
const shownGroups = () =>
  screen.getAllByRole("region").map((region) => ({
    heading: within(region).getByRole("heading").textContent,
    texts: within(region)
      .getAllByRole("article")
      .map((article) => within(article).getByRole("link").textContent),
  }));

describe("HighlightsPage", () => {
  it("まとまりごとに見出しを付け、中は読んだ順のまま並べる", () => {
    renderPage([
      highlight("気になる", "ATTENTION"),
      highlight("違い", "DIFFERENCE"),
      highlight("予定1", "MILESTONE"),
      highlight("予定2", "MILESTONE"),
      highlight("習慣", "HABIT"),
      highlight("変化なし", "DIFFERENCE"),
    ]);

    expect(shownGroups()).toEqual([
      { heading: "気にしておきたいこと", texts: ["気になる"] },
      { heading: "いつもとの違い", texts: ["違い", "変化なし"] },
      { heading: "習慣と傾向", texts: ["習慣"] },
      { heading: "節目と予定", texts: ["予定1", "予定2"] },
    ]);
  });

  it("カードのないまとまりは、見出しごと出さない", () => {
    renderPage([highlight("習慣", "HABIT")]);

    expect(shownGroups()).toEqual([{ heading: "習慣と傾向", texts: ["習慣"] }]);
  });

  it("1 件もなければ、ないことを伝える", () => {
    renderPage([]);

    expect(screen.queryByRole("region")).toBeNull();
    expect(
      screen.getByText("表示できるハイライトがありません。"),
    ).toBeInTheDocument();
  });
});
