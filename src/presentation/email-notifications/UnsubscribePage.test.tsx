import { act, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderWithRouter } from "@/features/navigation/testing/renderWithRouter";
import { UnsubscribePage } from "./UnsubscribePage";

const addToast = vi.hoisted(() => vi.fn());
vi.mock("@/components/ui", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/components/ui")>()),
  addToast,
}));

const fetchMock =
  vi.fn<(path: string, init?: RequestInit) => Promise<Response>>();

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubGlobal("fetch", fetchMock);
});

const open = () =>
  act(async () => renderWithRouter(<UnsubscribePage token="a/b" />));
const press = (name: string) =>
  act(async () => screen.getByRole("button", { name }).click());

describe("UnsubscribePage", () => {
  it("受け取っていれば、ボタンを押したときに止め、止まったことを表示する", async () => {
    fetchMock.mockResolvedValueOnce(Response.json({ isSubscribed: true }));
    await open();
    expect(fetchMock).toHaveBeenCalledExactlyOnceWith("/api/unsubscribe/a%2Fb");

    fetchMock.mockResolvedValueOnce(new Response("止めました"));
    await press("メールでの通知を止める");

    expect(fetchMock).toHaveBeenLastCalledWith("/unsubscribe/a%2Fb/one-click", {
      method: "POST",
    });
    expect(screen.getByText(/メールでの通知は止まっています。/)).toBeVisible();
    expect(addToast).toHaveBeenCalledWith({
      title: "メールでの通知を止めました",
      color: "success",
    });
  });

  it.each([
    ["サーバーのエラー", async () => new Response(null, { status: 500 })],
    ["つながらない", async () => Promise.reject(new Error("offline"))],
  ])("止められなければ（%s）、ボタンを残して伝える", async (_, reply) => {
    fetchMock.mockResolvedValueOnce(Response.json({ isSubscribed: true }));
    await open();

    fetchMock.mockImplementationOnce(reply);
    await press("メールでの通知を止める");

    expect(addToast).toHaveBeenCalledWith(
      expect.objectContaining({ color: "error" }),
    );
    expect(
      screen.getByRole("button", { name: "メールでの通知を止める" }),
    ).toBeEnabled();
  });

  it("止まっていれば、ボタンを出さない", async () => {
    fetchMock.mockResolvedValueOnce(Response.json({ isSubscribed: false }));
    await open();

    expect(screen.getByText(/メールでの通知は止まっています。/)).toBeVisible();
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("使えないリンクだと伝える", async () => {
    fetchMock.mockResolvedValueOnce(new Response("{}", { status: 404 }));
    await open();

    expect(screen.getByText(/このリンクは使えません。/)).toBeVisible();
  });

  it("読めなければ、読み直せるようにする", async () => {
    fetchMock.mockRejectedValueOnce(new Error("offline"));
    await open();
    expect(screen.getByText(/読み込めませんでした。/)).toBeVisible();

    fetchMock.mockResolvedValueOnce(Response.json({ isSubscribed: false }));
    await press("もう一度読み込む");
    expect(screen.getByText(/メールでの通知は止まっています。/)).toBeVisible();
  });
});
