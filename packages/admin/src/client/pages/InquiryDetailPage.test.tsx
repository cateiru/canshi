import { fireEvent, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import type {
  InquiryDetailResponse,
  ReplyToInquiryRequest,
} from "../../api/types";
import { INQUIRY_MESSAGE_MAX_LENGTH } from "../../models";
import { currentLocation, renderApp, stubApi } from "../test/render";

const DETAIL_PATH = "/inquiries/inquiry-1";
const REPLIES_PATH = `${DETAIL_PATH}/replies`;

const INQUIRY_DETAIL: InquiryDetailResponse = {
  inquiry: {
    id: "inquiry-1",
    userId: "user-1",
    userName: "たろう",
    lastMessageSender: "admin",
    lastMessageAt: "2026-10-02T00:00:00.000Z",
    createdAt: "2026-10-01T00:00:00.000Z",
    messages: [
      {
        id: "message-1",
        sender: "user",
        body: "体重のグラフが表示されません。\nスマートフォンで見ています。",
        createdAt: "2026-10-01T00:00:00.000Z",
      },
      {
        id: "message-2",
        sender: "admin",
        body: "体重のグラフの表示を修正しました。",
        createdAt: "2026-10-02T00:00:00.000Z",
      },
    ],
  },
};

describe("お問い合わせの詳細", () => {
  it("基本情報とやりとり、返信のフォームを表示する", async () => {
    stubApi({ [`GET ${DETAIL_PATH}`]: INQUIRY_DETAIL });
    await renderApp(DETAIL_PATH);

    expect(
      screen.getByRole("heading", { level: 2, name: "お問い合わせの詳細" }),
    ).toBeInTheDocument();
    const breadcrumb = within(
      screen.getByRole("navigation", { name: "パンくずリスト" }),
    );
    expect(
      breadcrumb.getByRole("link", { name: "お問い合わせ" }),
    ).toHaveAttribute("href", "/inquiries");
    expect(screen.getByText("inquiry-1").tagName).toBe("CODE");
    expect(screen.getByRole("link", { name: "たろう" })).toHaveAttribute(
      "href",
      "/users/user-1",
    );
    expect(screen.getByText("返信済み")).toBeInTheDocument();
    const [userMessage, adminMessage] = screen.getAllByRole("article");
    expect(userMessage).toHaveTextContent("ユーザー");
    expect(userMessage).toHaveTextContent("2026/10/01 09:00");
    expect(userMessage.textContent).toContain(
      INQUIRY_DETAIL.inquiry.messages[0].body,
    );
    expect(adminMessage).toHaveTextContent("運営（CANSHI）");
    expect(adminMessage).toHaveTextContent(
      "体重のグラフの表示を修正しました。",
    );
    expect(screen.getByRole("textbox", { name: "返信の内容" })).toHaveAttribute(
      "maxlength",
      String(INQUIRY_MESSAGE_MAX_LENGTH),
    );
  });

  it("存在しないお問い合わせは、見つからないことを表示する", async () => {
    stubApi({});
    await renderApp("/inquiries/missing");

    expect(
      screen.getByRole("heading", { level: 2, name: "ページが見つかりません" }),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        "お問い合わせが見つかりませんでした。ID が正しいか確かめてください。",
      ),
    ).toBeInTheDocument();
  });

  it("返信の ID と本文を送り、結果を表示してやりとりを読み込み直す", async () => {
    const body = "ご連絡ありがとうございます。";
    let sent: unknown = null;
    stubApi({
      [`GET ${DETAIL_PATH}`]: () => ({
        status: 200,
        body: sent
          ? {
              inquiry: {
                ...INQUIRY_DETAIL.inquiry,
                messages: [
                  ...INQUIRY_DETAIL.inquiry.messages,
                  {
                    id: "message-3",
                    sender: "admin",
                    body,
                    createdAt: "2026-10-03T00:00:00.000Z",
                  },
                ],
              },
            }
          : INQUIRY_DETAIL,
      }),
      [`POST ${REPLIES_PATH}`]: (init) => {
        sent = JSON.parse(String(init?.body));
        return { status: 201, body: { result: "replied" } };
      },
    });
    await renderApp(DETAIL_PATH);
    const textarea = screen.getByRole("textbox", { name: "返信の内容" });
    fireEvent.change(textarea, { target: { value: body } });
    screen.getByRole("button", { name: "返信する" }).click();

    expect(await screen.findByRole("status")).toHaveTextContent(
      "返信を送り、たろう に通知しました。",
    );
    expect(sent).toEqual({
      messageId: expect.stringMatching(/^[\da-f-]{36}$/),
      body,
    });
    expect(currentLocation()).toBe(`${DETAIL_PATH}?reply=replied`);
    expect(textarea).toHaveValue("");
    expect(await screen.findByText(body)).toBeInTheDocument();
  });

  it("空白だけの返信は送らず、入力欄にエラーを表示する", async () => {
    const fetchMock = stubApi({ [`GET ${DETAIL_PATH}`]: INQUIRY_DETAIL });
    await renderApp(DETAIL_PATH);
    const textarea = screen.getByRole("textbox", { name: "返信の内容" });
    fireEvent.change(textarea, { target: { value: "  \n  " } });
    screen.getByRole("button", { name: "返信する" }).click();

    expect(
      await screen.findByText("内容を入力してください"),
    ).toBeInTheDocument();
    expect(textarea).toHaveAttribute("aria-invalid", "true");
    expect(fetchMock).not.toHaveBeenCalledWith(
      `/api${REPLIES_PATH}`,
      expect.anything(),
    );
  });

  it.each([
    ["本文を変えない", ""],
    ["末尾に空白を足す", " \n"],
  ])(
    "送信に失敗したら本文を残し、同じ ID で送り直す（%s）",
    async (_label, suffix) => {
      const requests: unknown[] = [];
      stubApi({
        [`GET ${DETAIL_PATH}`]: INQUIRY_DETAIL,
        [`POST ${REPLIES_PATH}`]: (init) => {
          requests.push(JSON.parse(String(init?.body)));
          return requests.length === 1
            ? {
                status: 500,
                body: { error: "返信の結果を確認できませんでした。" },
              }
            : { status: 200, body: { result: "already-replied" } };
        },
      });
      await renderApp(DETAIL_PATH);
      const textarea = screen.getByRole("textbox", { name: "返信の内容" });
      const body = "お問い合わせありがとうございます。";
      fireEvent.change(textarea, { target: { value: body } });
      screen.getByRole("button", { name: "返信する" }).click();

      expect(await screen.findByRole("alert")).toHaveTextContent(
        "返信の結果を確認できませんでした。",
      );
      expect(textarea).toHaveValue(body);
      expect(currentLocation()).toBe(DETAIL_PATH);
      fireEvent.change(textarea, { target: { value: body + suffix } });
      screen.getByRole("button", { name: "返信する" }).click();

      expect(await screen.findByRole("status")).toHaveTextContent(
        "送り直した返信はすでに送られています。",
      );
      expect(requests).toHaveLength(2);
      expect(requests[1]).toEqual(requests[0]);
      expect(currentLocation()).toBe(`${DETAIL_PATH}?reply=already-replied`);
      expect(textarea).toHaveValue("");
    },
  );

  it("送信に失敗したあと本文を変えたら、別の ID で送る", async () => {
    const requests: ReplyToInquiryRequest[] = [];
    stubApi({
      [`GET ${DETAIL_PATH}`]: INQUIRY_DETAIL,
      [`POST ${REPLIES_PATH}`]: (init) => {
        requests.push(JSON.parse(String(init?.body)));
        return requests.length === 1
          ? {
              status: 500,
              body: { error: "返信の結果を確認できませんでした。" },
            }
          : { status: 201, body: { result: "replied" } };
      },
    });
    await renderApp(DETAIL_PATH);
    const textarea = screen.getByRole("textbox", { name: "返信の内容" });
    fireEvent.change(textarea, { target: { value: "返信 A" } });
    screen.getByRole("button", { name: "返信する" }).click();
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "返信の結果を確認できませんでした。",
    );

    fireEvent.change(textarea, { target: { value: "返信 B" } });
    screen.getByRole("button", { name: "返信する" }).click();

    expect(await screen.findByRole("status")).toHaveTextContent(
      "返信を送り、たろう に通知しました。",
    );
    expect(requests.map(({ body }) => body)).toEqual(["返信 A", "返信 B"]);
    expect(requests[1].messageId).not.toBe(requests[0].messageId);
  });
});
