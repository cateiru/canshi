import { act, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { GraphqlProvider } from "@/features/graphql/presentation/client/GraphqlProvider";
import { renderWithRouter } from "@/features/navigation/testing/renderWithRouter";
import { WaterRecordsPage } from "./WaterRecordsPage";

const router = { replace: vi.fn(), push: vi.fn() };
vi.mock("@/features/navigation/router", () => ({
  notFound: vi.fn(),
  usePathname: () => "/cats/cat-1/water-records",
  useRouter: () => router,
}));

const fetchMock =
  vi.fn<(url: string, init: RequestInit) => Promise<Response>>();
const sentQueries = () =>
  fetchMock.mock.calls.map(([, init]) =>
    /(?:query|mutation) (\w+)/.exec(JSON.parse(String(init.body)).query)?.at(1),
  );

beforeEach(() => {
  vi.clearAllMocks();
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

const list = (...times: string[]) =>
  Response.json({
    data: {
      cat: {
        __typename: "Cat",
        id: "cat-1",
        name: "たま",
        memorialDate: null,
        waterRecords: {
          __typename: "WaterRecordConnection",
          pageInfo: {
            __typename: "PageInfo",
            hasNextPage: false,
            hasPreviousPage: false,
            startCursor: "start",
            endCursor: "end",
          },
          edges: times.map((time) => ({
            __typename: "WaterRecordEdge",
            node: {
              __typename: "WaterRecord",
              id: `record-${time}`,
              occurredDate: "2026-12-24",
              occurredTime: time,
              measurementMethod: "SCALE",
              suppliedAmountMl: 100,
              remainingAmountMl: null,
              estimatedIntakeMl: null,
              hasSpill: false,
              wasWaterChanged: false,
              subjectiveAmount: null,
              memo: null,
              contributions: {
                __typename: "RecordContributions",
                contributors: [],
                history: [],
              },
            },
          })),
        },
      },
    },
  });

async function deleteFirstRecord(response: Response) {
  fetchMock.mockResolvedValueOnce(list("09:00", "08:00"));
  renderWithRouter(
    <GraphqlProvider>
      <WaterRecordsPage catId="cat-1" page={{}} />
    </GraphqlProvider>,
  );
  const record = await screen.findByLabelText("2026-12-24 09:00");
  act(() => within(record).getByRole("button", { name: "削除する" }).click());

  let reply: (response: Response) => void = () => {};
  fetchMock.mockResolvedValueOnce(response);
  fetchMock.mockImplementationOnce(
    () =>
      new Promise((resolve) => {
        reply = resolve;
      }),
  );
  await act(async () =>
    within(screen.getByRole("dialog"))
      .getByRole("button", { name: "削除する" })
      .click(),
  );
  await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(3));
  return (response: Response) => act(async () => reply(response));
}

it("削除した記録をすぐに消し、一覧を 1 回だけ読み直す", async () => {
  const replyList = await deleteFirstRecord(
    Response.json({ data: { deleteWaterRecord: "record-09:00" } }),
  );
  expect(screen.queryByLabelText("2026-12-24 09:00")).toBeNull();
  expect(screen.getByLabelText("2026-12-24 08:00")).toBeVisible();

  await replyList(list("08:00", "07:00"));
  expect(await screen.findByLabelText("2026-12-24 07:00")).toBeVisible();
  expect(sentQueries()).toEqual([
    "WaterRecordsPage",
    "DeleteWaterRecord",
    "WaterRecordsPage",
  ]);
});

it("ほかの人が先に削除していたら、読み直して消えるまで削除中にする", async () => {
  const replyList = await deleteFirstRecord(
    Response.json({
      data: null,
      errors: [{ message: "なし", extensions: { code: "NOT_FOUND" } }],
    }),
  );
  expect(screen.getByRole("button", { name: "削除中..." })).toBeDisabled();

  await replyList(list("08:00"));
  await waitFor(() =>
    expect(screen.queryByLabelText("2026-12-24 09:00")).toBeNull(),
  );
  expect(fetchMock).toHaveBeenCalledTimes(3);
});
