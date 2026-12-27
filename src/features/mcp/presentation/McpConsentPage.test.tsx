import { act, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  buildPermissionTree,
  DEFAULT_PERMISSIONS,
} from "@/features/external-access/domain/permissionRules";
import type { McpConsent } from "./consent";
import { McpConsentPage } from "./McpConsentPage";

const goToLogin = vi.hoisted(() => vi.fn());
vi.mock("@/features/graphql/presentation/client/login", () => ({ goToLogin }));

const QUERY = "client_id=client-1&state=a%26b";
const CONSENT: McpConsent = {
  clientName: "ChatGPT",
  redirectUri: "https://attacker.example/callback",
  userName: "たろう",
  permissionTree: {
    households: buildPermissionTree(
      DEFAULT_PERMISSIONS,
      [{ id: "house-1", name: "たろう家" }],
      [],
    ),
    catalogOperations: null,
  },
};

const fetchMock = vi.fn<(path: string) => Promise<Response>>();
beforeEach(() => {
  vi.clearAllMocks();
  vi.stubGlobal("fetch", fetchMock);
});

const open = async (reply: Response | Error) => {
  if (reply instanceof Error) {
    fetchMock.mockRejectedValueOnce(reply);
  } else {
    fetchMock.mockResolvedValueOnce(reply);
  }
  await act(async () => render(<McpConsentPage query={QUERY} />));
};

describe("McpConsentPage", () => {
  it("検証済みの接続先とアカウントを見せ、開いたときと同じクエリへ送る", async () => {
    await open(Response.json(CONSENT));

    expect(fetchMock).toHaveBeenCalledExactlyOnceWith(
      `/oauth/consent?${QUERY}`,
    );
    expect(
      screen.getByRole("heading", { name: /ChatGPT\s*が接続を求めています/ }),
    ).toBeVisible();
    expect(screen.getByText("attacker.example")).toBeVisible();
    expect(
      screen.getByText(
        "https://attacker.example/callback にリダイレクトされます",
      ),
    ).toBeVisible();
    expect(screen.getByText("たろう さん")).toBeVisible();

    const form = screen
      .getByRole("button", { name: "許可する" })
      .closest("form");
    expect(form).toHaveAttribute("action", `/oauth/authorize?${QUERY}`);
    expect(form).toHaveAttribute("method", "post");
    expect(
      screen.getByRole("checkbox", { name: /たろう家の記録を読む/ }),
    ).not.toBeChecked();
  });

  it("名前を名乗らないアプリは、そのことがわかるようにする", async () => {
    await open(Response.json({ ...CONSENT, clientName: null }));

    expect(screen.getByText(/（名前がありません）/)).toBeVisible();
  });

  it("リクエストが正しくなければ、許可のボタンを出さない", async () => {
    await open(new Response("{}", { status: 400 }));

    expect(
      screen.getByText(/接続のリクエストが正しくありません。/),
    ).toBeVisible();
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("途中でログインが切れていれば、ログイン画面へ移る", async () => {
    await open(new Response("{}", { status: 401 }));

    expect(goToLogin).toHaveBeenCalledOnce();
  });

  it.each([
    [
      "回数の制限",
      new Response("", { status: 429 }),
      /短い時間に操作が集中しています/,
    ],
    [
      "サーバーのエラー",
      new Response("", { status: 500 }),
      /読み込めませんでした。/,
    ],
    ["つながらない", new Error("offline"), /読み込めませんでした。/],
  ])("読めなければ（%s）、読み直せるようにする", async (_, reply, message) => {
    await open(reply);
    expect(screen.getByText(message)).toBeVisible();

    fetchMock.mockResolvedValueOnce(Response.json(CONSENT));
    await act(async () =>
      screen.getByRole("button", { name: "もう一度読み込む" }).click(),
    );
    expect(screen.getByRole("button", { name: "許可する" })).toBeVisible();
  });
});
