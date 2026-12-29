import { act, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { LoginOptions } from "@/domain/auth/loginOptions";
import { renderWithRouter } from "@/features/navigation/testing/renderWithRouter";
import { LoginPage } from "./LoginPage";

const replace = vi.fn();
const fetchMock = vi.fn<() => Promise<Response>>();

beforeEach(() => {
  replace.mockReset();
  vi.stubGlobal("fetch", fetchMock);
  vi.stubGlobal("location", { ...window.location, replace });
});

const open = async (reply: LoginOptions | number | Error) => {
  fetchMock.mockImplementation(async () => {
    if (reply instanceof Error) {
      throw reply;
    }
    return typeof reply === "number"
      ? new Response(null, { status: reply })
      : Response.json(reply);
  });
  await act(async () =>
    renderWithRouter(<LoginPage callbackUrl="/cats?x=1" />),
  );
};

describe("LoginPage", () => {
  it("読み終わる前から、Auth0 でのログインのボタンを出す", () => {
    fetchMock.mockReturnValue(new Promise(() => {}));
    renderWithRouter(<LoginPage callbackUrl="/" />);

    expect(
      screen.getByRole("button", { name: "ログイン・新規登録" }),
    ).toBeVisible();
  });

  it("開発用のログインを使う環境では、メールアドレスのフォームに切り替える", async () => {
    await open({ developmentLogin: true, isLoggedIn: false, devPages: true });

    const field = screen.getByLabelText(/メールアドレス（開発用）/);
    const form = field.closest("form");
    expect(form).toHaveAttribute("action", "/login/development");
    expect(form).toHaveAttribute("method", "post");
    expect(form).toHaveFormValues({ callbackUrl: "/cats?x=1" });
    expect(replace).not.toHaveBeenCalled();
  });

  it("もうログインしていれば、ログイン後の遷移先へ移る", async () => {
    await open({ developmentLogin: true, isLoggedIn: true, devPages: true });

    expect(replace).toHaveBeenCalledExactlyOnceWith("/cats?x=1");
  });

  it.each([
    ["サーバーのエラー", 500],
    ["つながらない", new Error("offline")],
  ])("読めなくても（%s）、ログインのボタンは使える", async (_, reply) => {
    await open(reply);

    expect(
      screen.getByRole("button", { name: "ログイン・新規登録" }),
    ).toBeVisible();
    expect(replace).not.toHaveBeenCalled();
  });
});
