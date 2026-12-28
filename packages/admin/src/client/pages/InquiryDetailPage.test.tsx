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
const CLOSE_PATH = `${DETAIL_PATH}/close`;

/** ユーザーが解決済みにしたお問い合わせ */
const RESOLVED_DETAIL = (
  closedBy: "user" | "admin" = "user",
): InquiryDetailResponse => ({
  inquiry: {
    ...INQUIRY_DETAIL.inquiry,
    status: "resolved",
    closedAt: "2026-10-03T00:00:00.000Z",
    closedBy,
  },
});

const INQUIRY_DETAIL: InquiryDetailResponse = {
  inquiry: {
    id: "inquiry-1",
    userId: "user-1",
    userName: "たろう",
    lastMessageSender: "admin",
    lastMessageAt: "2026-10-02T00:00:00.000Z",
    status: "open",
    closedAt: null,
    closedBy: null,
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

  it("解決済み・クローズにしたお問い合わせは、終えた日時を表示し、返信と終える操作を出さない", async () => {
    stubApi({ [`GET ${DETAIL_PATH}`]: RESOLVED_DETAIL() });
    await renderApp(DETAIL_PATH);

    expect(screen.getByText("解決済み")).toBeInTheDocument();
    expect(
      screen.getByText("2026/10/03 09:00（ユーザーが終えた）"),
    ).toBeInTheDocument();
    expect(
      screen.getByText("このお問い合わせは解決済みのため、返信できません。"),
    ).toBeInTheDocument();
    expect(screen.queryByRole("textbox", { name: "返信の内容" })).toBeNull();
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("確認してから解決済みにし、結果を表示して読み込み直す", async () => {
    let sent: unknown = null;
    stubApi({
      [`GET ${DETAIL_PATH}`]: () => ({
        status: 200,
        body: sent ? RESOLVED_DETAIL("admin") : INQUIRY_DETAIL,
      }),
      [`POST ${CLOSE_PATH}`]: (init) => {
        sent = JSON.parse(String(init?.body));
        return { status: 200, body: { result: "closed" } };
      },
    });
    await renderApp(DETAIL_PATH);

    fireEvent.click(screen.getByRole("button", { name: "解決済みにする" }));
    const dialog = screen.getByRole("dialog", { name: "解決済みにする" });
    expect(dialog).toHaveTextContent("元に戻せません");
    expect(sent).toBeNull();
    fireEvent.click(
      within(dialog).getByRole("button", { name: "解決済みにする" }),
    );

    expect(await screen.findByRole("status")).toHaveTextContent(
      "解決済みにしました。",
    );
    expect(sent).toEqual({ status: "resolved" });
    expect(currentLocation()).toBe(`${DETAIL_PATH}?close=resolved`);
    expect(
      await screen.findByText("2026/10/03 09:00（運営が終えた）"),
    ).toBeInTheDocument();
  });

  it("ほかの操作で先に終えられていたら、そのことを表示して今の状態を読み込み直す", async () => {
    let closed = false;
    stubApi({
      [`GET ${DETAIL_PATH}`]: () => ({
        status: 200,
        body: closed ? RESOLVED_DETAIL() : INQUIRY_DETAIL,
      }),
      [`POST ${CLOSE_PATH}`]: () => {
        closed = true;
        return {
          status: 409,
          body: { error: "このお問い合わせは、すでに解決済みになっています。" },
        };
      },
    });
    await renderApp(DETAIL_PATH);

    fireEvent.click(screen.getByRole("button", { name: "クローズする" }));
    fireEvent.click(
      within(screen.getByRole("dialog", { name: "クローズする" })).getByRole(
        "button",
        { name: "クローズする" },
      ),
    );

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "ほかの操作で先に終えられていたため、状態を変えませんでした。",
    );
    expect(currentLocation()).toBe(`${DETAIL_PATH}?close=conflict`);
    expect(
      await screen.findByText(
        "このお問い合わせは解決済みのため、返信できません。",
      ),
    ).toBeInTheDocument();
  });

  it("返信を送る前にユーザーが終えていたら、送れなかったことを表示して読み込み直す", async () => {
    let closed = false;
    stubApi({
      [`GET ${DETAIL_PATH}`]: () => ({
        status: 200,
        body: closed ? RESOLVED_DETAIL() : INQUIRY_DETAIL,
      }),
      [`POST ${REPLIES_PATH}`]: () => {
        closed = true;
        return {
          status: 409,
          body: {
            error:
              "このお問い合わせは解決済み・クローズになっているため、返信できません。",
            code: "inquiry-closed",
          },
        };
      },
    });
    await renderApp(DETAIL_PATH);
    fireEvent.change(screen.getByRole("textbox", { name: "返信の内容" }), {
      target: { value: "返信" },
    });
    screen.getByRole("button", { name: "返信する" }).click();

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "このお問い合わせは解決済み・クローズになっていたため、返信を送れませんでした。",
    );
    expect(currentLocation()).toBe(`${DETAIL_PATH}?reply=closed`);
    expect(
      await screen.findByText(
        "このお問い合わせは解決済みのため、返信できません。",
      ),
    ).toBeInTheDocument();
  });
});
