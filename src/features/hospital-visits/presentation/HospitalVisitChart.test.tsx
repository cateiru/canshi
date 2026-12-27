import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { HospitalVisitCalendarDatum } from "./chart";
import { HospitalVisitChart } from "./HospitalVisitChart";

vi.mock("./HospitalVisitChartCanvas", () => ({
  default: ({ data }: { data: HospitalVisitCalendarDatum[] }) => (
    <div data-testid="chart-canvas">{data.length}</div>
  ),
}));

afterEach(() => {
  cleanup();
  // 開閉状態は localStorage に保存されるため、テストごとに初期状態へ戻す
  window.localStorage.clear();
});

const RANGE = { from: "2025-09-17", to: "2026-09-16" };

const DATA: HospitalVisitCalendarDatum[] = [
  { day: "2026-01-10", value: 1 },
  { day: "2026-09-15", value: 2 },
];

describe("HospitalVisitChart", () => {
  it("初期表示ではグラフが折りたたまれている", () => {
    render(<HospitalVisitChart data={DATA} range={RANGE} />);

    const trigger = screen.getByRole("button", { name: "通院日カレンダー" });
    expect(trigger).toHaveAttribute("aria-expanded", "false");
  });

  it("開くと、期間内の通院した日をキャンバスに渡す", async () => {
    render(<HospitalVisitChart data={DATA} range={RANGE} />);

    fireEvent.click(screen.getByRole("button", { name: "通院日カレンダー" }));

    expect(await screen.findByTestId("chart-canvas")).toHaveTextContent("2");
  });

  it("記録を読めるまで、カレンダーの代わりに知らせを出す", async () => {
    const onOpen = vi.fn();
    render(
      <HospitalVisitChart
        data={[]}
        range={RANGE}
        onOpen={onOpen}
        fallback={<p>読み込み中</p>}
      />,
    );
    expect(onOpen).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: "通院日カレンダー" }));

    await waitFor(() => expect(onOpen).toHaveBeenCalled());
    expect(screen.getByText("読み込み中")).toBeVisible();
    expect(screen.queryByTestId("chart-canvas")).not.toBeInTheDocument();
  });
});
