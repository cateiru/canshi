import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { CalendarFeedActions } from "./CalendarFeedActions";

const actions = vi.hoisted(() => ({
  issueCalendarFeedAction: vi.fn(),
  deleteCalendarFeedAction: vi.fn(),
}));
vi.mock("./actions", () => actions);

const TOKEN = "a".repeat(43);

beforeEach(() => {
  vi.resetAllMocks();
  actions.issueCalendarFeedAction.mockResolvedValue({ token: TOKEN });
  actions.deleteCalendarFeedAction.mockResolvedValue(undefined);
});

describe("CalendarFeedActions", () => {
  it("発行していなければ、発行して URL を表示する", async () => {
    render(<CalendarFeedActions issued={false} />);
    expect(screen.queryByRole("button", { name: "停止する" })).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "URL を発行する" }));

    const dialog = await screen.findByRole("dialog", {
      name: "URL を発行しました",
    });
    expect(actions.issueCalendarFeedAction).toHaveBeenCalledTimes(1);
    expect(within(dialog).getByLabelText("カレンダーの URL")).toHaveValue(
      `${window.location.origin}/calendar/${TOKEN}.ics`,
    );
  });

  it("作り直すときは、確認してから発行し直す", async () => {
    render(<CalendarFeedActions issued />);

    fireEvent.click(screen.getByRole("button", { name: "URL を作り直す" }));
    const confirm = screen.getByRole("dialog", {
      name: "URL を作り直しますか？",
    });
    expect(confirm).toHaveTextContent("今の URL は使えなくなる");
    expect(actions.issueCalendarFeedAction).not.toHaveBeenCalled();

    fireEvent.click(within(confirm).getByRole("button", { name: "作り直す" }));

    expect(
      await screen.findByRole("dialog", { name: "URL を発行しました" }),
    ).toBeInTheDocument();
    expect(actions.issueCalendarFeedAction).toHaveBeenCalledTimes(1);
  });

  it("発行できなかったときは、URL のダイアログを開かない", async () => {
    actions.issueCalendarFeedAction.mockResolvedValue({
      formError: "短い時間に操作が集中しています。",
    });
    render(<CalendarFeedActions issued={false} />);

    fireEvent.click(screen.getByRole("button", { name: "URL を発行する" }));

    await waitFor(() =>
      expect(actions.issueCalendarFeedAction).toHaveBeenCalledTimes(1),
    );
    expect(
      screen.queryByRole("dialog", { name: "URL を発行しました" }),
    ).toBeNull();
  });

  it("停止するときは、確認してから削除する", async () => {
    render(<CalendarFeedActions issued />);

    fireEvent.click(screen.getByRole("button", { name: "停止する" }));
    const confirm = screen.getByRole("dialog", {
      name: "カレンダーとの連携を停止しますか？",
    });
    fireEvent.click(within(confirm).getByRole("button", { name: "停止する" }));

    await waitFor(() =>
      expect(actions.deleteCalendarFeedAction).toHaveBeenCalledTimes(1),
    );
  });
});
