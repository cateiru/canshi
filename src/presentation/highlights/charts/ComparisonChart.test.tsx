import { render, screen, within } from "@testing-library/react";
import { expect, it } from "vitest";
import { ComparisonChart } from "./ComparisonChart";

const bar = (label: string, value: number, valueText: string) => ({
  label,
  value,
  valueText,
  isEmphasized: false,
});

const widthOf = (label: string) => {
  const row = screen.getByText(label).parentElement as HTMLElement;
  return row.querySelector<HTMLElement>("[data-emphasized]")?.style.width;
};

it("名前と値を並べ、組ごとに、いちばん大きい値に合わせた長さで描く", () => {
  render(
    <ComparisonChart
      __typename="HighlightComparisonChart"
      groups={[
        {
          title: "カロリー（1日）",
          bars: [bar("今週", 150, "150kcal"), bar("先週", 200, "200kcal")],
        },
        {
          title: "食べた量（1日）",
          bars: [bar("今週の量", 58, "58g"), bar("先週の量", 58, "58g")],
        },
      ]}
      note="1日の平均"
    />,
  );

  expect(screen.getByText("カロリー（1日）")).toBeInTheDocument();
  expect(screen.getByText("1日の平均")).toBeInTheDocument();
  const row = screen.getByText("今週").parentElement as HTMLElement;
  expect(within(row).getByRole("definition")).toHaveTextContent("150kcal");
  expect(widthOf("今週")).toBe("75%");
  expect(widthOf("先週")).toBe("100%");
  expect(widthOf("今週の量")).toBe("100%");
});

it("すべて 0 でも描ける", () => {
  render(
    <ComparisonChart
      __typename="HighlightComparisonChart"
      groups={[{ title: null, bars: [bar("始める前", 0, "0回")] }]}
      note={null}
    />,
  );

  expect(widthOf("始める前")).toBe("0%");
});
