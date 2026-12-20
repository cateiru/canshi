import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import type {
  AnnouncementResponse,
  AnnouncementsResponse,
  SendAnnouncementRequest,
} from "../../api/types";
import { currentLocation, renderApp, stubApi } from "../test/render";

const ANNOUNCEMENT: AnnouncementResponse["announcement"] = {
  id: "announcement-1",
  title: "メンテナンスのお知らせ",
  body: "メンテナンスを行います。\nご不便をおかけします。",
  sendsPush: true,
  sendsEmail: false,
  createdAt: "2026-10-01T00:00:00.000Z",
};

describe("お知らせの一覧", () => {
  it("送ったお知らせと、送るページへのリンクを表示する", async () => {
    const { body: _, ...summary } = ANNOUNCEMENT;
    stubApi({
      "GET /announcements": {
        announcements: [summary],
      } satisfies AnnouncementsResponse,
    });
    await renderApp("/announcements");

    expect(
      screen.getByRole("link", { name: "お知らせを送る" }),
    ).toHaveAttribute("href", "/announcements/new");
    const row = screen.getByRole("row", { name: /メンテナンスのお知らせ/ });
    expect(
      within(row).getByRole("link", { name: "メンテナンスのお知らせ" }),
    ).toHaveAttribute("href", "/announcements/announcement-1");
    expect(
      within(row)
        .getAllByRole("cell")
        .map((cell) => cell.textContent),
    ).toEqual(["あり", "なし", "2026/10/01 09:00"]);
  });

  it("送ったお知らせがなければ、そのことを表示する", async () => {
    stubApi({ "GET /announcements": { announcements: [] } });
    await renderApp("/announcements");
    expect(screen.getByText("送ったお知らせはありません。")).toBeVisible();
  });
});

describe("お知らせの詳細", () => {
  it("内容と、送った直後の結果を表示する", async () => {
    stubApi({
      "GET /announcements/announcement-1": { announcement: ANNOUNCEMENT },
    });
    await renderApp("/announcements/announcement-1?sent=1");

    expect(screen.getByRole("status")).toHaveTextContent(
      "お知らせを、すべてのユーザーの通知センターに送りました。プッシュ通知は、次の定期送信（15分ごと）で送ります。",
    );
    expect(
      screen.getByRole("heading", { name: "メンテナンスのお知らせ" }),
    ).toBeVisible();
    expect(screen.getByText(/メンテナンスを行います。/).textContent).toBe(
      ANNOUNCEMENT.body,
    );
  });

  it("存在しないお知らせは、見つからないことを表示する", async () => {
    stubApi({});
    await renderApp("/announcements/missing");
    expect(
      screen.getByRole("heading", { level: 2, name: "ページが見つかりません" }),
    ).toBeVisible();
  });
});

describe("お知らせを送る", () => {
  function fill(label: string, value: string) {
    fireEvent.change(screen.getByRole("textbox", { name: label }), {
      target: { value },
    });
  }

  it("入力に誤りがあれば、確認のダイアログを開かない", async () => {
    stubApi({});
    await renderApp("/announcements/new");
    fireEvent.click(screen.getByRole("button", { name: "内容を確かめる" }));

    expect(screen.getByText("タイトルを入力してください")).toBeVisible();
    expect(screen.getByText("本文を入力してください")).toBeVisible();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("確認してから送り、同じ内容の送り直しには同じ ID を使う", async () => {
    const sent: SendAnnouncementRequest[] = [];
    stubApi({
      "POST /announcements": (init) => {
        sent.push(JSON.parse(String(init?.body)));
        return sent.length === 1
          ? { status: 500, body: { error: "送れませんでした" } }
          : { status: 200, body: { result: "already-sent" } };
      },
    });
    await renderApp("/announcements/new");
    fill("タイトル", " メンテナンスのお知らせ ");
    fill("本文", "メンテナンスを\n行います。");
    fireEvent.click(
      screen.getByRole("checkbox", { name: "プッシュ通知で送る" }),
    );

    fireEvent.click(screen.getByRole("button", { name: "内容を確かめる" }));
    const dialog = await screen.findByRole("dialog");
    expect(dialog).toHaveTextContent("メンテナンスを 行います。");
    expect(dialog).toHaveTextContent("通知センター・プッシュ通知");
    expect(sent).toEqual([]);

    // 1 回目は失敗し、閉じてから同じ内容をもう一度送る
    fireEvent.click(
      within(dialog).getByRole("button", { name: "すべてのユーザーに送る" }),
    );
    expect(await within(dialog).findByRole("alert")).toHaveTextContent(
      "送れませんでした",
    );
    fireEvent.click(within(dialog).getByRole("button", { name: "キャンセル" }));
    await waitFor(() =>
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument(),
    );
    fireEvent.click(screen.getByRole("button", { name: "内容を確かめる" }));
    fireEvent.click(
      await screen.findByRole("button", { name: "すべてのユーザーに送る" }),
    );

    await waitFor(() =>
      expect(currentLocation()).toBe(`/announcements/${sent[0].id}?sent=1`),
    );
    expect(sent[0]).toEqual({
      id: expect.stringMatching(/^[0-9a-f-]{36}$/),
      title: "メンテナンスのお知らせ",
      body: "メンテナンスを\n行います。",
      sendsPush: true,
      sendsEmail: false,
    });
    expect(sent[1]).toEqual(sent[0]);
  });

  it("内容を変えたら、別のお知らせとして新しい ID で送る", async () => {
    const sent: SendAnnouncementRequest[] = [];
    stubApi({
      "POST /announcements": (init) => {
        sent.push(JSON.parse(String(init?.body)));
        return { status: 500, body: { error: "送れませんでした" } };
      },
    });
    await renderApp("/announcements/new");
    fill("タイトル", "タイトル");
    for (const body of ["1 回目", "2 回目"]) {
      fill("本文", body);
      fireEvent.click(screen.getByRole("button", { name: "内容を確かめる" }));
      const dialog = await screen.findByRole("dialog");
      fireEvent.click(
        within(dialog).getByRole("button", { name: "すべてのユーザーに送る" }),
      );
      await within(dialog).findByRole("alert");
      fireEvent.click(
        within(dialog).getByRole("button", { name: "キャンセル" }),
      );
      await waitFor(() =>
        expect(screen.queryByRole("dialog")).not.toBeInTheDocument(),
      );
    }
    expect(sent).toHaveLength(2);
    expect(sent[1].id).not.toBe(sent[0].id);
  });
});
