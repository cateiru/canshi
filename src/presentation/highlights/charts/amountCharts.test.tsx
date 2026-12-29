import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { BcsChart } from "./BcsChart";
import { CountChart } from "./CountChart";
import { ListChart } from "./ListChart";
import { MemoChart } from "./MemoChart";
import { RankingChart } from "./RankingChart";
import { ShareChart } from "./ShareChart";

const value = (label: string, value: number, valueText: string) => ({
  label,
  value,
  valueText,
  isEmphasized: false,
});

const shapes = (container: HTMLElement, selector: string) => [
  ...container.querySelectorAll<HTMLElement>(`[aria-hidden="true"]${selector}`),
];

describe("ShareChart", () => {
  it("値の割合で帯を分け、0 のものは内訳にだけ出す", () => {
    const { container } = render(
      <ShareChart
        __typename="HighlightShareChart"
        segments={[
          { ...value("ふつう", 6, "6回"), isEmphasized: true },
          value("柔らかい", 2, "2回"),
          value("液体", 0, "0回"),
        ]}
      />,
    );

    expect(
      shapes(container, " [data-emphasized]").map(({ style, dataset }) => [
        style.flexGrow,
        dataset.emphasized,
      ]),
    ).toEqual([
      ["6", "true"],
      ["2", "false"],
    ]);
    expect(
      screen.getAllByRole("listitem").map(({ textContent }) => textContent),
    ).toEqual(["ふつう 6回", "柔らかい 2回", "液体 0回"]);
  });
});

describe("RankingChart", () => {
  it("名前と値を並べ、いちばん大きい値に合わせた長さで描く", () => {
    const { container } = render(
      <RankingChart
        __typename="HighlightRankingChart"
        items={[
          value("病院", 8000, "8,000円"),
          value("ごはん", 2000, "2,000円"),
        ]}
      />,
    );

    expect(
      screen.getAllByRole("listitem").map(({ textContent }) => textContent),
    ).toEqual(["病院8,000円", "ごはん2,000円"]);
    expect(
      shapes(container, "[data-emphasized]").map(({ style }) => style.width),
    ).toEqual(["100%", "25%"]);
  });
});

describe("ListChart", () => {
  it("名前と値を組にして並べる", () => {
    render(
      <ListChart
        __typename="HighlightListChart"
        items={[
          { label: "給水器", valueText: "3日前", isEmphasized: true },
          { label: "猫砂", valueText: "あと1日", isEmphasized: false },
        ]}
      />,
    );

    expect(
      screen.getAllByRole("term").map(({ textContent }) => textContent),
    ).toEqual(["給水器", "猫砂"]);
    expect(
      screen.getAllByRole("definition").map(({ textContent }) => textContent),
    ).toEqual(["3日前", "あと1日"]);
  });
});

describe("CountChart", () => {
  it("1 回を 1 つの四角にし、塗りの後に枠を並べる", () => {
    const { container } = render(
      <CountChart
        __typename="HighlightCountChart"
        filledCount={2}
        outlinedCount={1}
        note="塗りは時間どおり 2回、枠はそれ以外 1回"
      />,
    );

    expect(
      shapes(container, " [data-filled]").map(({ dataset }) => dataset.filled),
    ).toEqual(["true", "true", "false"]);
    expect(screen.getByText(/塗りは時間どおり/)).toBeInTheDocument();
  });
});

describe("BcsChart", () => {
  it("今回と前回の段階に印を付ける", () => {
    render(
      <BcsChart
        __typename="HighlightBcsChart"
        score={4}
        previousScore={3}
        note="点線が前回（3）、塗りが今回（4）"
      />,
    );

    expect(screen.getByText("4")).toHaveAttribute("data-current", "true");
    expect(screen.getByText("3")).toHaveAttribute("data-previous", "true");
    expect(screen.getByText("5")).toHaveAttribute("data-current", "false");
    expect(screen.getByText("5")).toHaveAttribute("data-previous", "false");
  });
});

describe("MemoChart", () => {
  it("本文を引用にし、日付とラベルを添える", () => {
    render(
      <MemoChart
        __typename="HighlightMemoChart"
        body="こたつから出てこない"
        caption="2025年12月22日・日常"
      />,
    );

    expect(screen.getByRole("blockquote")).toHaveTextContent(
      "こたつから出てこない",
    );
    expect(screen.getByText("2025年12月22日・日常").tagName).toBe("FIGCAPTION");
  });
});
