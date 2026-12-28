import { fireEvent, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { NotificationKind } from "@/db/schema";
import { renderWithRouter } from "@/features/navigation/testing/renderWithRouter";
import { NotificationActions } from "./NotificationActions";
import {
  MarkCleaningNotificationDoneDocument,
  MarkNotificationDoneDocument,
  SnoozeNotificationDocument,
} from "./notifications.generated";

const { addToast, runAction } = vi.hoisted(() => ({
  addToast: vi.fn(),
  runAction: vi.fn(),
}));
vi.mock("@/components/ui", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/components/ui")>()),
  addToast,
}));
vi.mock("@/features/graphql/presentation/client/useGraphqlAction", () => ({
  useGraphqlAction:
    (document: unknown, reload: () => Promise<void>) => (variables: unknown) =>
      runAction(document, variables, reload),
}));

const reload = async () => {};

function renderActions(kind: NotificationKind, url = "/cats") {
  return renderWithRouter(
    <NotificationActions
      notificationId="n1"
      kind={kind}
      url={url}
      reload={reload}
    />,
  );
}

describe("NotificationActions", () => {
  beforeEach(() => {
    addToast.mockReset();
    runAction.mockReset().mockResolvedValue(true);
  });

  it.each(["birthday_yearly", "birthday_half_year", "days_milestone"] as const)(
    "お祝いの通知（%s）は延期・無視を出さず「おめでとう」だけを表示する",
    (kind) => {
      renderActions(kind);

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

  it("「おめでとう」を押すと通知を完了にする", async () => {
    renderActions("days_milestone");

    fireEvent.click(screen.getByRole("button", { name: "おめでとう" }));

    await waitFor(() => {
      expect(runAction.mock.calls).toEqual([
        [MarkNotificationDoneDocument, { id: "n1" }, reload],
      ]);
    });
    expect(addToast).not.toHaveBeenCalled();
  });

  it("延期する日数を渡す", async () => {
    renderActions("shampoo_elapsed");

    fireEvent.click(screen.getByRole("button", { name: "1週間延期" }));

    await waitFor(() => {
      expect(runAction.mock.calls).toEqual([
        [SnoozeNotificationDocument, { id: "n1", days: 7 }, reload],
      ]);
    });
  });

  it("掃除の通知は、掃除の記録を追加できたときだけ、そのことを知らせる", async () => {
    runAction.mockResolvedValueOnce(false);
    renderActions("cleaning_due");
    const button = screen.getByRole("button", { name: "掃除して完了にする" });

    fireEvent.click(button);
    await waitFor(() => expect(button).toBeEnabled());
    expect(runAction.mock.calls).toEqual([
      [MarkCleaningNotificationDoneDocument, { id: "n1" }, reload],
    ]);
    expect(addToast).not.toHaveBeenCalled();

    fireEvent.click(button);
    await waitFor(() =>
      expect(addToast).toHaveBeenCalledWith({
        title: "掃除記録を追加しました",
        color: "success",
      }),
    );
  });

  it("お祝い以外の通知は、完了・延期・無視を表示する", () => {
    renderActions("shampoo_elapsed");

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
    renderActions("inquiry_replied", "/contact/inquiry-1");

    expect(screen.getAllByRole("button")).toHaveLength(1);
    expect(screen.getByRole("button", { name: "完了にする" })).toBeVisible();
    expect(screen.getByRole("link", { name: "返信する" })).toHaveAttribute(
      "href",
      "/contact/inquiry-1#reply",
    );
  });

  it("運営からのお知らせの通知は延期・無視を出さず、「完了にする」と「詳細を見る」を表示する", () => {
    const { container } = renderActions(
      "announcement",
      "/announcements/announcement-1",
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
    renderActions("inquiry_replied", "/contact/inquiry-1");

    fireEvent.click(screen.getByRole("button", { name: "完了にする" }));

    await waitFor(() => {
      expect(runAction).toHaveBeenCalledWith(
        MarkNotificationDoneDocument,
        { id: "n1" },
        reload,
      );
    });
  });
});
