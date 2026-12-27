import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { GraphqlProvider } from "@/features/graphql/presentation/client/GraphqlProvider";
import { getNaiveUtcNow, splitDateTimeUtc } from "@/features/shared/datetime";
import { CatCleaningRecordChart } from "./CatCleaningRecordChart";
import type { CleaningRecordCalendarDatum } from "./recordChart";

vi.mock("next/navigation", () => ({ notFound: vi.fn() }));
vi.mock("./CleaningRecordChartCanvas", () => ({
  default: ({ data }: { data: CleaningRecordCalendarDatum[] }) => (
    <div data-testid="chart-canvas">
      {data.map(({ day, value }) => `${day}:${value}`).join(",")}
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
  // 開閉状態は localStorage に保存されるため、テストごとに初期状態へ戻す
  window.localStorage.clear();
});

it("開くまで読まず、開いたときに今日までの 1 年分を読んで描く", async () => {
  const { date: today } = splitDateTimeUtc(getNaiveUtcNow());
  fetchMock.mockResolvedValue(
    Response.json({
      data: {
        cleaningTarget: {
          __typename: "CleaningTarget",
          id: "target-1",
          calendar: [
            { __typename: "CleaningCalendarDay", date: today, count: 2 },
          ],
        },
      },
    }),
  );
  render(
    <GraphqlProvider userId="user-1">
      <CatCleaningRecordChart catId="cat-1" targetId="target-1" />
    </GraphqlProvider>,
  );
  expect(fetchMock).not.toHaveBeenCalled();

  fireEvent.click(screen.getByRole("button", { name: "実施日カレンダー" }));

  expect(await screen.findByTestId("chart-canvas")).toHaveTextContent(
    `${today}:2`,
  );
  expect(fetchMock).toHaveBeenCalledOnce();
  const { variables } = JSON.parse(String(fetchMock.mock.calls[0][1].body));
  expect(variables).toMatchObject({ targetId: "target-1", to: today });
});
