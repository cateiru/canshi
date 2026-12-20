import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  dismissNotificationAction,
  markNotificationDoneAction,
  snoozeNotificationAction,
} from "./actions";
import { NotificationActions } from "./NotificationActions";

const refresh = vi.fn();

vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh }),
}));

vi.mock("./actions", () => ({
  dismissNotificationAction: vi.fn(),
  markCleaningNotificationDoneAction: vi.fn(),
  markNotificationDoneAction: vi.fn(),
  resolveSymptomNotificationAction: vi.fn(),
  snoozeNotificationAction: vi.fn(),
}));

describe("NotificationActions", () => {
  beforeEach(() => {
    vi.mocked(markNotificationDoneAction).mockReset();
    vi.mocked(dismissNotificationAction).mockReset();
    vi.mocked(snoozeNotificationAction).mockReset();
    refresh.mockReset();
  });

  it.each(["birthday_yearly", "birthday_half_year", "days_milestone"] as const)(
    "お祝いの通知（%s）は延期・無視を出さず「おめでとう」だけを表示する",
    (kind) => {
      render(
        <NotificationActions notificationId="n1" kind={kind} url="/cats" />,
      );

      expect(screen.getAllByRole("button")).toHaveLength(1);
      expect(screen.getByRole("button", { name: "おめでとう" })).toBeVisible();
      expect(
        screen.queryByRole("button", { name: "完了にする" }),
      ).not.toBeInTheDocument();
      expect(
        screen.queryByRole("button", { name: /延期/ }),
      ).not.toBeInTheDocument();
      expect(
        screen.queryByRole("button", { name: "無視する" }),
      ).not.toBeInTheDocument();
    },
  );

  it("「おめでとう」を押すと通知を完了にし、表示を更新する", async () => {
    vi.mocked(markNotificationDoneAction).mockResolvedValue({});
    render(
      <NotificationActions
        notificationId="n1"
        kind="days_milestone"
        url="/cats"
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: "おめでとう" }));

    await waitFor(() => {
      expect(markNotificationDoneAction).toHaveBeenCalledWith("n1");
    });
    await waitFor(() => {
      expect(refresh).toHaveBeenCalled();
    });
  });

  it("お祝い以外の通知は、完了・延期・無視を表示する", () => {
    render(
      <NotificationActions
        notificationId="n1"
        kind="shampoo_elapsed"
        url="/cats"
      />,
    );

    expect(screen.getByRole("button", { name: "完了にする" })).toBeVisible();
    expect(screen.getByRole("button", { name: "1日延期" })).toBeVisible();
    expect(screen.getByRole("button", { name: "3日延期" })).toBeVisible();
    expect(screen.getByRole("button", { name: "1週間延期" })).toBeVisible();
    expect(screen.getByRole("button", { name: "無視する" })).toBeVisible();
    expect(
      screen.queryByRole("button", { name: "おめでとう" }),
    ).not.toBeInTheDocument();
  });

  it("お問い合わせへの返信の通知は「完了にする」と、続きを送るフォームを開く「返信する」を表示する", () => {
    render(
      <NotificationActions
        notificationId="n1"
        kind="inquiry_replied"
        url="/contact/inquiry-1"
      />,
    );

    expect(screen.getAllByRole("button")).toHaveLength(1);
    expect(screen.getByRole("button", { name: "完了にする" })).toBeVisible();
    expect(screen.getByRole("link", { name: "返信する" })).toHaveAttribute(
      "href",
      "/contact/inquiry-1#reply",
    );
  });

  it("運営からのお知らせの通知は延期・無視を出さず、「完了にする」と「詳細を見る」を表示する", () => {
    const { container } = render(
      <NotificationActions
        notificationId="n1"
        kind="announcement"
        url="/announcements/announcement-1"
      />,
    );

    expect(screen.getByRole("link", { name: "詳細を見る" })).toHaveAttribute(
      "href",
      "/announcements/announcement-1",
    );
    // ほかの通知と同じく、対応済みにする操作を先に置く
    expect(
      [...container.querySelectorAll("button, a")].map(
        (element) => element.textContent,
      ),
    ).toEqual(["完了にする", "詳細を見る"]);
  });

  it("お問い合わせへの返信の通知の「完了にする」は、通知だけを完了にする", async () => {
    vi.mocked(markNotificationDoneAction).mockResolvedValue({});
    render(
      <NotificationActions
        notificationId="n1"
        kind="inquiry_replied"
        url="/contact/inquiry-1"
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: "完了にする" }));

    await waitFor(() => {
      expect(markNotificationDoneAction).toHaveBeenCalledWith("n1");
    });
  });
});
