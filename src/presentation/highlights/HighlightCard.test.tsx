import { render, screen } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router";
import { describe, expect, it } from "vitest";
import { HIGHLIGHT_SAMPLE_SECTIONS } from "@/app/dev/highlights/samples";
import { HighlightCard } from "./HighlightCard";
import type { HighlightCardFieldsFragment } from "./highlights.generated";

const shampoo: HighlightCardFieldsFragment = {
  kind: "shampooIntervalExceeded",
  group: "DIFFERENCE",
  recordTypes: ["SHAMPOO"],
  text: "前回から82日。いつもの間隔より12日長めです。",
  chart: null,
};

function renderCard(overrides: Partial<HighlightCardFieldsFragment> = {}) {
  const router = createMemoryRouter([
    {
      path: "/",
      element: (
        <HighlightCard catId="cat-1" highlight={{ ...shampoo, ...overrides }} />
      ),
    },
  ]);
  return render(<RouterProvider router={router} />);
}

describe("HighlightCard", () => {
  it("記録の名前と文を出し、文から記録の一覧へ移れる", () => {
    renderCard();

    expect(screen.getByText("シャンプー")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: shampoo.text })).toHaveAttribute(
      "href",
      "/cats/cat-1/shampoo-records",
    );
  });

  it("2 つの記録をまたぐカードは、両方の名前を並べ、先のほうの一覧へ移る", () => {
    renderCard({ recordTypes: ["MEDICATION_DOSE", "SYMPTOM"] });

    expect(screen.getByText("服薬と症状")).toBeInTheDocument();
    expect(screen.getByRole("link")).toHaveAttribute(
      "href",
      "/cats/cat-1/medications",
    );
  });

  it.each([
    ["BIRTHDAY", "誕生日"],
    ["ADOPTION", "お迎え"],
    ["MEMORIAL", "メモリー"],
    ["RECORD_STREAK", "記録の続き"],
    ["RECORD_COUNT", "記録の数"],
    ["FAMILY", "家族の記録"],
  ] as const)(
    "一覧のない %s のカードは、リンクにせず右矢印も出さない",
    (type, name) => {
      const { container } = renderCard({ recordTypes: [type] });

      expect(screen.getByText(name)).toBeInTheDocument();
      expect(screen.getByText(shampoo.text)).toBeInTheDocument();
      expect(screen.queryByRole("link")).not.toBeInTheDocument();
      // 記録のアイコンだけ
      expect(container.querySelectorAll("svg")).toHaveLength(1);
    },
  );

  it("知らない種類のグラフは描かず、文だけを出す", () => {
    const chart = { __typename: "HighlightFutureChart" } as never;
    renderCard({ chart });

    expect(screen.getByRole("article")).toHaveTextContent(
      `シャンプー${shampoo.text}`,
    );
  });
});

describe("ハイライトのグラフ", () => {
  const samples = HIGHLIGHT_SAMPLE_SECTIONS.flatMap(
    ({ highlights }) => highlights,
  );

  it.each(samples)("図形は読み上げの対象から外す：$text", (highlight) => {
    const { container } = renderCard(highlight);

    // 文字のない要素（棒・点など）は、どれも aria-hidden の中にある
    const shapes = [...container.querySelectorAll("*")].filter(
      (element) => element.textContent === "",
    );
    for (const shape of shapes) {
      expect(shape.closest('[aria-hidden="true"]'), shape.outerHTML).not.toBe(
        null,
      );
    }
  });
});
