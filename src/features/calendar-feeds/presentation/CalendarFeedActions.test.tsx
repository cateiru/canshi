import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { GraphqlRequestError } from "@/features/graphql/presentation/client/request";
import { CalendarFeedActions } from "./CalendarFeedActions";

const { issueFeed, deleteFeed } = vi.hoisted(() => ({
  issueFeed: vi.fn(),
  deleteFeed: vi.fn(),
}));
vi.mock("@/features/graphql/presentation/client/useGraphqlMutation", () => ({
  useGraphqlMutation: () => issueFeed,
}));
vi.mock("@/features/graphql/presentation/client/useGraphqlAction", () => ({
  useGraphqlAction: () => deleteFeed,
}));

const FEED_URL = "https://canshi.app/calendar/token.ics";
const reload = async () => {};

beforeEach(() => {
  vi.resetAllMocks();
  issueFeed.mockResolvedValue({ issueCalendarFeed: { url: FEED_URL } });
  deleteFeed.mockResolvedValue(true);
});

describe("CalendarFeedActions", () => {
  it("発行していなければ、発行して URL を表示する", async () => {
    render(<CalendarFeedActions issued={false} reload={reload} />);
    expect(screen.queryByRole("button", { name: "停止する" })).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "URL を発行する" }));

    const dialog = await screen.findByRole("dialog", {
      name: "URL を発行しました",
    });
    expect(issueFeed).toHaveBeenCalledTimes(1);
    expect(within(dialog).getByLabelText("カレンダーの URL")).toHaveValue(
      FEED_URL,
    );
  });

  it("作り直すときは、確認してから発行し直す", async () => {
    render(<CalendarFeedActions issued reload={reload} />);

    fireEvent.click(screen.getByRole("button", { name: "URL を作り直す" }));
    const confirm = screen.getByRole("dialog", {
      name: "URL を作り直しますか？",
    });
    expect(confirm).toHaveTextContent("今の URL は使えなくなる");
    expect(issueFeed).not.toHaveBeenCalled();

    fireEvent.click(within(confirm).getByRole("button", { name: "作り直す" }));

    expect(
      await screen.findByRole("dialog", { name: "URL を発行しました" }),
    ).toBeInTheDocument();
    expect(issueFeed).toHaveBeenCalledTimes(1);
  });

  it("発行できなかったときは、URL のダイアログを開かない", async () => {
    issueFeed.mockRejectedValue(
      new GraphqlRequestError("短い時間に操作が集中しています", "RATE_LIMITED"),
    );
    render(<CalendarFeedActions issued={false} reload={reload} />);

    fireEvent.click(screen.getByRole("button", { name: "URL を発行する" }));

    await waitFor(() => expect(issueFeed).toHaveBeenCalledTimes(1));
    expect(
      screen.queryByRole("dialog", { name: "URL を発行しました" }),
    ).toBeNull();
  });

  it("停止するときは、確認してから削除する", async () => {
    render(<CalendarFeedActions issued reload={reload} />);

    fireEvent.click(screen.getByRole("button", { name: "停止する" }));
    const confirm = screen.getByRole("dialog", {
      name: "カレンダーとの連携を停止しますか？",
    });
    fireEvent.click(within(confirm).getByRole("button", { name: "停止する" }));

    await waitFor(() => expect(deleteFeed).toHaveBeenCalledTimes(1));
  });
});
