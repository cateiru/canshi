import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { GraphqlProvider } from "@/features/graphql/presentation/client/GraphqlProvider";
import { getNaiveUtcNow, splitDateTimeUtc } from "@/features/shared/datetime";
import { CatPoopRecordChart } from "./CatPoopRecordChart";
import type { PoopChartPoint } from "./chart";

vi.mock("next/navigation", () => ({ notFound: vi.fn() }));
vi.mock("./PoopRecordChartCanvas", () => ({
  default: ({ points }: { points: PoopChartPoint[] }) => (
    <div data-testid="chart-canvas">
      {points.map(({ id, consistency }) => `${id}:${consistency}`).join(",")}
    </div>
  ),
}));

const fetchMock =
  vi.fn<(url: string, init: RequestInit) => Promise<Response>>();

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
  window.localStorage.clear();
});

const renderChart = () =>
  render(
    <GraphqlProvider userId="user-1">
      <CatPoopRecordChart catId="cat-1" />
    </GraphqlProvider>,
  );

const openChart = () =>
  fireEvent.click(screen.getByRole("button", { name: "うんちの時間帯" }));

it("開くまで読まず、開いたときに期間の記録を読んで描く", async () => {
  const { date } = splitDateTimeUtc(getNaiveUtcNow());
  fetchMock.mockResolvedValue(
    Response.json({
      data: {
        cat: {
          __typename: "Cat",
          id: "cat-1",
          poopChart: [
            {
              __typename: "PoopChartPoint",
              recordId: "record-1",
              date,
              time: "08:30",
              consistency: "SOFT",
            },
          ],
        },
      },
    }),
  );
  renderChart();
  expect(fetchMock).not.toHaveBeenCalled();

  openChart();

  expect(await screen.findByTestId("chart-canvas")).toHaveTextContent(
    "record-1:soft",
  );
  expect(fetchMock).toHaveBeenCalledOnce();
});

it("読めなかったときは理由を出し、もう一度読み込める", async () => {
  fetchMock.mockResolvedValue(
    Response.json({
      errors: [
        {
          message: "少し時間をおいてから、もう一度お試しください",
          extensions: { code: "RATE_LIMITED" },
        },
      ],
    }),
  );
  renderChart();

  openChart();

  expect(await screen.findByText(/少し時間をおいてから/)).toBeInTheDocument();
  expect(
    screen.getByRole("button", { name: "もう一度読み込む" }),
  ).toBeInTheDocument();
});
