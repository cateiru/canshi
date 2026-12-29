import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { ColumnChart } from "./ColumnChart";
import { DayChart } from "./DayChart";
import { LineChart } from "./LineChart";
import { ProgressChart } from "./ProgressChart";
import { TimeChart } from "./TimeChart";
import type { ChartOf } from "./types";
import { WeekdayChart } from "./WeekdayChart";

const column = (label: string, value: number | null, isEmphasized = false) => ({
  label,
  value,
  valueText: value === null ? null : `${value}kcal`,
  isEmphasized,
});

const day = (date: string, isMarked = false) => ({ date, isMarked });

/** 位置を決めて置いた文字の、中央の位置（%） */
function centerOf(text: HTMLElement): number {
  const { marginLeft, width } = (text.parentElement as HTMLElement).style;
  return Number.parseFloat(marginLeft) + Number.parseFloat(width) / 2;
}

describe("ColumnChart", () => {
  const renderColumns = (
    columns: ReturnType<typeof column>[],
    average: number | null = null,
  ) =>
    render(
      <ColumnChart
        __typename="HighlightColumnChart"
        columns={columns}
        average={average}
        note={null}
      />,
    ).container;

  const heights = (container: HTMLElement) =>
    [...container.querySelectorAll<HTMLElement>("[data-emphasized]")].map(
      ({ style }) => [style.gridColumn, style.height],
    );

  it("いちばん大きい値に合わせた高さで描き、記録のない null は描かない", () => {
    const container = renderColumns([
      column("日", 200),
      column("月", null),
      column("火", 0),
      column("水", 50, true),
    ]);

    expect(heights(container)).toEqual([
      ["1", "100%"],
      ["3", "0%"],
      ["4", "25%"],
    ]);
  });

  it("平均がどの値よりも大きければ、平均に合わせた高さにする", () => {
    const container = renderColumns([column("月", 50, true)], 200);

    expect(heights(container)).toEqual([["1", "25%"]]);
    expect(screen.getByText("点線は平均")).toBeInTheDocument();
  });

  it("値は強調した棒にだけ付け、ラベルと続けて読み上げる", () => {
    const container = renderColumns([
      column("先週", 229),
      column("今週", 220, true),
    ]);

    expect(screen.queryByText("229kcal")).not.toBeInTheDocument();
    for (const element of container.querySelectorAll('[aria-hidden="true"]')) {
      element.remove();
    }
    expect(container).toHaveTextContent(/^今週220kcal$/);
  });

  it("棒が多いときはラベルを間引き、強調した棒のラベルを優先する", () => {
    renderColumns(
      Array.from({ length: 12 }, (_, index) =>
        column(`${index + 1}月`, 1, index === 10),
      ),
    );

    expect(
      screen.getAllByText(/^\d+月$/).map(({ textContent }) => textContent),
    ).toEqual(["1月", "4月", "7月", "11月"]);
  });
});

describe("DayChart", () => {
  const renderDays = (days: ReturnType<typeof day>[], markedLabel = "印") =>
    render(
      <DayChart
        __typename="HighlightDayChart"
        days={days}
        startLabel="12月1日"
        endLabel="きょう"
        markedLabel={markedLabel}
      />,
    ).container;

  it("印のある日だけを高くする", () => {
    const container = renderDays([
      day("2026-12-01"),
      day("2026-12-02", true),
      day("2026-12-03"),
    ]);

    expect(
      [...container.querySelectorAll<HTMLElement>("[data-marked]")].map(
        ({ dataset }) => dataset.marked,
      ),
    ).toEqual(["false", "true", "false"]);
  });

  it.each([
    [50, Array(50).fill("1")],
    [100, Array(10).fill("10")],
    [365, [...Array(36).fill("10"), "5"]],
  ])("%i 日のとき、多ければ 10 日ずつを 1 本にまとめる", (count, expected) => {
    const container = renderDays(
      Array.from({ length: count }, (_, index) =>
        day(
          new Date(Date.UTC(2026, 0, 1 + index)).toISOString().slice(0, 10),
          true,
        ),
      ),
    );

    const bars = [...container.querySelectorAll<HTMLElement>("[data-marked]")];
    expect(bars.map(({ style }) => style.flexGrow)).toEqual(expected);
    expect(bars.every(({ dataset }) => dataset.marked === "true")).toBe(true);
  });

  it("印の文字を、続いた日の真ん中に置く", () => {
    renderDays([
      day("2026-12-01"),
      day("2026-12-02", true),
      day("2026-12-03", true),
      day("2026-12-04"),
    ]);

    expect(centerOf(screen.getByText("印"))).toBeCloseTo(50);
  });

  it("最後の日まで続いているときは、印の文字を始まった日に置く", () => {
    renderDays([
      day("2026-12-01"),
      day("2026-12-02", true),
      day("2026-12-03", true),
      day("2026-12-04", true),
    ]);

    expect(centerOf(screen.getByText("印"))).toBeCloseTo(37.5);
  });

  it("印のある日がなければ、印の文字を出さない", () => {
    renderDays([day("2026-12-01"), day("2026-12-02")]);

    expect(screen.queryByText("印")).not.toBeInTheDocument();
  });
});

describe("WeekdayChart", () => {
  it("日付から曜日を求め、印のある日に印を付ける", () => {
    const { container } = render(
      <WeekdayChart
        __typename="HighlightWeekdayChart"
        days={[day("2026-12-20"), day("2026-12-21", true)]}
        mark="CHECK"
      />,
    );

    expect(container).toHaveTextContent(/^日月$/);
    expect(
      [...container.querySelectorAll<HTMLElement>("[data-marked]")].map(
        (circle) => [
          circle.dataset.marked,
          circle.querySelector("svg") !== null,
        ],
      ),
    ).toEqual([
      ["false", false],
      ["true", true],
    ]);
  });
});

describe("ProgressChart", () => {
  it.each([
    [0.25, 25],
    [1.2, 100],
    [-0.1, 0],
  ])("進み具合が %s のとき、今の位置を %s%% にする", (progress, expected) => {
    render(
      <ProgressChart
        __typename="HighlightProgressChart"
        startLabel="3歳"
        currentLabel="きょう"
        endLabel="4歳"
        progress={progress}
      />,
    );

    expect(screen.getByText("3歳")).toBeInTheDocument();
    expect(screen.getByText("4歳")).toBeInTheDocument();
    expect(centerOf(screen.getByText("きょう"))).toBeCloseTo(expected);
  });
});

describe("TimeChart", () => {
  it("時刻を 1 日の中の位置に置き、同じ時刻は 1 つにまとめる", () => {
    const { container } = render(
      <TimeChart
        __typename="HighlightTimeChart"
        times={["00:00", "07:30", "07:30", "18:00"]}
      />,
    );

    expect(
      [...container.querySelectorAll<HTMLElement>('[style*="left:"]')]
        .filter(({ textContent }) => !textContent)
        .map(({ style }) => style.left),
    ).toEqual(["0%", "31.25%", "75%"]);
  });
});

describe("LineChart", () => {
  type Line = ChartOf<"Line">["lines"][number];
  const line = (
    values: Record<string, number>,
    props: Partial<Line> = {},
  ): Line => ({
    title: null,
    points: Object.entries(values).map(([date, value]) => ({
      date,
      value,
      valueText: `${value}kg`,
    })),
    startLabel: null,
    endLabel: null,
    band: null,
    ...props,
  });
  const renderLines = (...lines: Line[]) =>
    render(<LineChart __typename="HighlightLineChart" lines={lines} />)
      .container;
  /** 線が通る点。横・縦とも 0〜1 で、縦は下が 0 */
  const plotted = (container: HTMLElement) =>
    (container.querySelector("path")?.getAttribute("d") ?? "")
      .slice(1)
      .split("C")
      .map((curve) => {
        const [x, y] = curve.split(/[ ,]/).map(Number).slice(-2);
        return [x, 1 - y].map((value) => Number(value.toFixed(3)));
      });

  it("日付のあいだの長さと、値の範囲に合わせて線を引く", () => {
    const container = renderLines(
      line({ "2026-12-01": 4, "2026-12-02": 5, "2026-12-05": 3 }),
    );

    expect(plotted(container)).toEqual([
      [0.12, 0.5],
      [0.31, 1],
      [0.88, 0],
    ]);
  });

  it("値の文字は、始めと終わりの点にだけ付ける", () => {
    renderLines(
      line(
        { "2026-12-01": 4, "2026-12-02": 5, "2026-12-05": 3 },
        { startLabel: "12月1日", endLabel: "きょう" },
      ),
    );

    expect(
      screen.getAllByText(/kg$/).map(({ textContent }) => textContent),
    ).toEqual(["4kg", "3kg"]);
    expect(screen.getByText("12月1日")).toBeInTheDocument();
    expect(screen.getByText("きょう")).toBeInTheDocument();
  });

  it("変化が値の 5% より小さいときは、大きな変化に見えないよう描く", () => {
    const container = renderLines(
      line({ "2026-12-01": 100, "2026-12-02": 99 }),
    );

    expect(plotted(container)).toEqual([
      [0.12, 0.6],
      [0.88, 0.4],
    ]);
  });

  it("幅があるときは、幅に合わせた範囲で描く", () => {
    const container = renderLines(
      line(
        { "2026-12-01": 4.1, "2026-12-02": 4.2 },
        { band: { min: 4, max: 4.2 } },
      ),
    );

    expect(plotted(container)).toEqual([
      [0.12, 0.5],
      [0.88, 1],
    ]);
  });

  it.each([
    ["点が 1 つ", { "2026-12-01": 4 }, [[0.12, 0.5]], 1],
    [
      "すべて 0",
      { "2026-12-01": 0, "2026-12-02": 0 },
      [
        [0.12, 0.5],
        [0.88, 0.5],
      ],
      2,
    ],
  ])("%s だけでも、位置を計算できる", (_name, values, expected, labels) => {
    const container = renderLines(line(values as Record<string, number>));

    expect(plotted(container)).toEqual(expected);
    expect(screen.getAllByText(/kg$/)).toHaveLength(labels);
  });

  it("点がなくても壊れない", () => {
    expect(() => renderLines(line({}))).not.toThrow();
  });

  it("2 本あるときは、見出しを付けて縦に並べる", () => {
    const container = renderLines(
      line({ "2026-12-01": 4 }, { title: "カロリー" }),
      line({ "2026-12-01": 5 }, { title: "体重" }),
    );

    expect(container).toHaveTextContent(/^カロリー4kg体重5kg$/);
    expect(within(container).getAllByText(/カロリー|体重/)).toHaveLength(2);
  });
});
