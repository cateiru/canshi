import {
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { FeedingChartPoint } from "./chart";
import { FeedingChart } from "./FeedingChart";

vi.mock("./FeedingChartCanvas", () => ({
  default: ({
    points,
    metric,
  }: {
    points: FeedingChartPoint[];
    metric: string;
  }) => <div data-testid={`chart-canvas-${metric}`}>{points.length}</div>,
}));

afterEach(() => {
  cleanup();
  // 開閉状態は localStorage に保存されるため、テストごとに初期状態へ戻す
  window.localStorage.clear();
});

const NOW = "2026-09-30T00:00:00.000Z";

const POINTS: FeedingChartPoint[] = [
  {
    occurredAtIso: "2025-01-01T00:00:00.000Z",
    totalIntakeG: 20,
    totalIntakeMl: null,
    totalKcal: 60,
  },
  {
    occurredAtIso: "2026-08-05T00:00:00.000Z",
    totalIntakeG: 30,
    totalIntakeMl: null,
    totalKcal: 90,
  },
  {
    occurredAtIso: "2026-09-15T00:00:00.000Z",
    totalIntakeG: 40,
    totalIntakeMl: null,
    totalKcal: 120,
  },
];

function openChart() {
  fireEvent.click(screen.getByRole("button", { name: "ごはんの推移" }));
}

describe("FeedingChart", () => {
  it("読み終わるまでは、グラフの代わりに渡されたものを出し、食べた量とカロリーを選べるようにしておく", async () => {
    const onOpen = vi.fn();
    render(
      <FeedingChart
        points={[]}
        now={NOW}
        onOpen={onOpen}
        fallback={<p>読み込んでいます</p>}
      />,
    );
    expect(onOpen).not.toHaveBeenCalled();

    openChart();

    await vi.waitFor(() => expect(onOpen).toHaveBeenCalled());
    expect(screen.getByText("読み込んでいます")).toBeInTheDocument();
    expect(
      screen.queryByText("この期間の記録はありません。"),
    ).not.toBeInTheDocument();
    const metrics = within(
      screen.getByRole("radiogroup", { name: "グラフの種類" }),
    );
    expect(metrics.getAllByRole("radio")).toHaveLength(2);
    expect(metrics.getByRole("radio", { name: "食べた量" })).toBeChecked();
  });

  it("初期表示ではグラフが折りたたまれている", () => {
    render(<FeedingChart points={POINTS} now={NOW} />);

    const trigger = screen.getByRole("button", { name: "ごはんの推移" });
    expect(trigger).toHaveAttribute("aria-expanded", "false");
  });

  it("開くと初期表示（直近3ヶ月）で期間内の件数が食べた量のキャンバスにだけ渡る", async () => {
    render(<FeedingChart points={POINTS} now={NOW} />);

    openChart();

    expect(await screen.findByTestId("chart-canvas-intake")).toHaveTextContent(
      "2",
    );
    expect(screen.queryByTestId("chart-canvas-kcal")).not.toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: "食べた量（推定）" }),
    ).toBeInTheDocument();
  });

  it("グラフの種類をカロリーに切り替えるとカロリーのキャンバスだけを表示する", async () => {
    render(<FeedingChart points={POINTS} now={NOW} />);

    openChart();

    const group = screen.getByRole("radiogroup", { name: "グラフの種類" });
    fireEvent.click(within(group).getByRole("radio", { name: "カロリー" }));

    expect(await screen.findByTestId("chart-canvas-kcal")).toHaveTextContent(
      "2",
    );
    expect(screen.queryByTestId("chart-canvas-intake")).not.toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: "カロリー（推定）" }),
    ).toBeInTheDocument();
  });

  it("期間を切り替えると表示中のキャンバスに渡る件数が変わる", async () => {
    render(<FeedingChart points={POINTS} now={NOW} />);

    openChart();

    const metricGroup = screen.getByRole("radiogroup", {
      name: "グラフの種類",
    });
    fireEvent.click(
      within(metricGroup).getByRole("radio", { name: "カロリー" }),
    );
    const periodGroup = screen.getByRole("radiogroup", { name: "表示期間" });
    fireEvent.click(within(periodGroup).getByRole("radio", { name: "全期間" }));

    expect(await screen.findByTestId("chart-canvas-kcal")).toHaveTextContent(
      "3",
    );
  });

  it("ml の商品を記録していなければ、飲んだ量は選べない", () => {
    render(<FeedingChart points={POINTS} now={NOW} />);

    openChart();

    const group = screen.getByRole("radiogroup", { name: "グラフの種類" });
    expect(
      within(group).queryByRole("radio", { name: "飲んだ量" }),
    ).not.toBeInTheDocument();
  });

  it("ml の商品を記録した日があれば、飲んだ量に切り替えてその日の点だけを渡す", async () => {
    const points: FeedingChartPoint[] = [
      ...POINTS,
      {
        occurredAtIso: "2026-09-20T00:00:00.000Z",
        totalIntakeG: null,
        totalIntakeMl: 50,
        totalKcal: 30,
      },
    ];
    render(<FeedingChart points={points} now={NOW} />);

    openChart();

    const group = screen.getByRole("radiogroup", { name: "グラフの種類" });
    fireEvent.click(within(group).getByRole("radio", { name: "飲んだ量" }));

    expect(
      await screen.findByTestId("chart-canvas-intakeMl"),
    ).toHaveTextContent("1");
    expect(
      screen.getByRole("heading", { name: "飲んだ量（推定）" }),
    ).toBeInTheDocument();
  });

  it("ml の商品だけを記録していれば、最初から飲んだ量を表示する", async () => {
    const points: FeedingChartPoint[] = [
      {
        occurredAtIso: "2026-09-20T00:00:00.000Z",
        totalIntakeG: null,
        totalIntakeMl: 50,
        totalKcal: 30,
      },
    ];
    render(<FeedingChart points={points} now={NOW} />);

    openChart();

    expect(
      await screen.findByTestId("chart-canvas-intakeMl"),
    ).toHaveTextContent("1");
    const group = screen.getByRole("radiogroup", { name: "グラフの種類" });
    expect(
      within(group).queryByRole("radio", { name: "食べた量" }),
    ).not.toBeInTheDocument();
  });

  it("選択期間に記録がない場合はメッセージを表示しキャンバスを描画しない", async () => {
    const oldPoints: FeedingChartPoint[] = [
      {
        occurredAtIso: "2026-01-01T00:00:00.000Z",
        totalIntakeG: 20,
        totalIntakeMl: null,
        totalKcal: 60,
      },
    ];
    render(<FeedingChart points={oldPoints} now={NOW} />);

    openChart();

    const group = screen.getByRole("radiogroup", { name: "表示期間" });
    fireEvent.click(within(group).getByRole("radio", { name: "直近1ヶ月" }));

    expect(
      await screen.findByText("この期間の記録はありません。"),
    ).toBeInTheDocument();
    expect(screen.queryByTestId("chart-canvas-intake")).not.toBeInTheDocument();
    expect(screen.queryByTestId("chart-canvas-kcal")).not.toBeInTheDocument();
  });
});
