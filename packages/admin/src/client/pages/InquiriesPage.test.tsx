import { screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import type { InquiriesResponse } from "../../api/types";
import {
  CLOSED_INQUIRY_LIST_LIMIT,
  REPLIED_INQUIRY_LIST_LIMIT,
} from "../../models";
import { renderApp, stubApi } from "../test/render";

const INQUIRIES: InquiriesResponse = {
  awaiting: [
    {
      id: "inquiry-1",
      userId: "user-1",
      userName: "たろう",
      summary: "体重のグラフが表示されません。",
      lastMessageSender: "user",
      lastMessageAt: "2026-10-01T00:00:00.000Z",
      status: "open",
      closedAt: null,
      closedBy: null,
      createdAt: "2026-10-01T00:00:00.000Z",
    },
  ],
  replied: [
    {
      id: "inquiry-2",
      userId: "user-2",
      userName: "はなこ",
      summary: "通知の設定を変更したいです。",
      lastMessageSender: "admin",
      lastMessageAt: "2026-10-03T00:00:00.000Z",
      status: "open",
      closedAt: null,
      closedBy: null,
      createdAt: "2026-10-02T00:00:00.000Z",
    },
  ],
  closed: [
    {
      id: "inquiry-3",
      userId: "user-1",
      userName: "たろう",
      summary: "文字を大きくしたいです。",
      lastMessageSender: "admin",
      lastMessageAt: "2026-10-04T00:00:00.000Z",
      status: "resolved",
      closedAt: "2026-10-05T00:00:00.000Z",
      closedBy: "user",
      createdAt: "2026-10-04T00:00:00.000Z",
    },
    {
      id: "inquiry-4",
      userId: "user-2",
      userName: "はなこ",
      summary: "ログインできません。",
      lastMessageSender: "user",
      lastMessageAt: "2026-10-01T00:00:00.000Z",
      status: "closed",
      closedAt: "2026-10-04T00:00:00.000Z",
      closedBy: "admin",
      createdAt: "2026-10-01T00:00:00.000Z",
    },
  ],
};

describe("お問い合わせの一覧", () => {
  it("返信を待っているものと返信したものを表示し、詳細へリンクする", async () => {
    stubApi({ "GET /inquiries": INQUIRIES });
    await renderApp("/inquiries");

    const awaiting = within(
      screen.getByRole("table", { name: "返信を待っているお問い合わせ" }),
    );
    expect(
      awaiting.getByRole("link", { name: "体重のグラフが表示されません。" }),
    ).toHaveAttribute("href", "/inquiries/inquiry-1");
    expect(awaiting.getByRole("link", { name: "たろう" })).toHaveAttribute(
      "href",
      "/users/user-1",
    );
    const replied = within(
      screen.getByRole("table", { name: "返信したお問い合わせ" }),
    );
    expect(
      replied.getByRole("link", { name: "通知の設定を変更したいです。" }),
    ).toHaveAttribute("href", "/inquiries/inquiry-2");
    expect(replied.getByText("2026/10/03 09:00")).toBeInTheDocument();
    expect(
      screen.getByText(
        `最後のメッセージの新しい順に、${REPLIED_INQUIRY_LIST_LIMIT}件まで表示します。`,
      ),
    ).toBeInTheDocument();
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("解決済み・クローズにしたものは、状態と終えた日時・終えた側を表示する", async () => {
    stubApi({ "GET /inquiries": INQUIRIES });
    await renderApp("/inquiries");

    const closed = within(
      screen.getByRole("table", {
        name: "解決済み・クローズにしたお問い合わせ",
      }),
    );
    const [, resolvedRow, closedRow] = closed.getAllByRole("row");
    expect(
      within(resolvedRow).getByRole("link", {
        name: "文字を大きくしたいです。",
      }),
    ).toHaveAttribute("href", "/inquiries/inquiry-3");
    expect(resolvedRow).toHaveTextContent("解決済み");
    expect(resolvedRow).toHaveTextContent("2026/10/05 09:00");
    expect(resolvedRow).toHaveTextContent("ユーザーが終えた");
    expect(closedRow).toHaveTextContent("クローズ");
    expect(closedRow).toHaveTextContent("運営が終えた");
    expect(
      screen.getByText(
        `終えた日時の新しい順に、${CLOSED_INQUIRY_LIST_LIMIT}件まで表示します。`,
      ),
    ).toBeInTheDocument();
  });

  it("お問い合わせがなければその旨を表示する", async () => {
    stubApi({ "GET /inquiries": { awaiting: [], replied: [], closed: [] } });
    await renderApp("/inquiries");

    expect(
      screen.getByText("返信を待っているお問い合わせはありません。"),
    ).toBeInTheDocument();
    expect(
      screen.getByText("返信したお問い合わせはありません。"),
    ).toBeInTheDocument();
    expect(
      screen.getByText("解決済み・クローズにしたお問い合わせはありません。"),
    ).toBeInTheDocument();
    expect(screen.queryByRole("table")).toBeNull();
  });
});
