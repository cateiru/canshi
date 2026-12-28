import { act, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { GraphqlProvider } from "@/features/graphql/presentation/client/GraphqlProvider";
import { AppHeader } from "@/features/navigation/AppHeader";
import { renderWithRouter } from "@/features/navigation/testing/renderWithRouter";
import { ViewerProvider } from "./ViewerProvider";

const { usePathname } = vi.hoisted(() => ({ usePathname: vi.fn() }));
vi.mock("@/features/navigation/router", () => ({
  usePathname,
  notFound: vi.fn(),
}));

const fetchMock = vi.fn<typeof fetch>();
const reloadPage = vi.fn();
const assign = vi.fn();

beforeEach(() => {
  vi.resetAllMocks();
  usePathname.mockReturnValue("/cats");
  vi.stubGlobal("fetch", fetchMock);
  vi.stubGlobal("location", {
    ...window.location,
    pathname: "/cats",
    search: "",
    reload: reloadPage,
    assign,
  });
});

afterEach(() => {
  vi.unstubAllGlobals();
});

function replyViewer(id: string, unreadNotificationCount = 0) {
  fetchMock.mockImplementation(async () =>
    Response.json({
      data: {
        __typename: "Query",
        viewer: { __typename: "Viewer", id, unreadNotificationCount },
      },
    }),
  );
}

function replyGuest() {
  fetchMock.mockImplementation(async () =>
    Response.json(
      {
        errors: [
          {
            message: "ログインしてください",
            extensions: { code: "UNAUTHENTICATED" },
          },
        ],
      },
      { status: 401 },
    ),
  );
}

function renderHeader() {
  renderWithRouter(
    <GraphqlProvider>
      <ViewerProvider>
        <AppHeader />
      </ViewerProvider>
    </GraphqlProvider>,
  );
}

const returnToTab = () =>
  act(async () => {
    document.dispatchEvent(new Event("visibilitychange"));
  });

const linkNames = () =>
  screen.queryAllByRole("link").map((link) => link.getAttribute("aria-label"));

describe("ViewerProvider・AppHeader", () => {
  it("ログインの要るページでは、読み終わる前からリンクを出し、件数を後から足す", async () => {
    replyViewer("user-1", 3);
    renderHeader();

    expect(linkNames()).toEqual(["通知", "設定"]);
    expect(screen.getByRole("banner")).toHaveAttribute("aria-busy", "true");
    expect(
      await screen.findByRole("link", { name: "通知、未読 3 件" }),
    ).toBeVisible();
    expect(screen.getByRole("banner")).toHaveAttribute("aria-busy", "false");
  });

  it("ログインしていなくても見られるページでは、ログイン中だとわかってからリンクを出す", async () => {
    usePathname.mockReturnValue("/help");
    replyViewer("user-1");
    renderHeader();

    expect(linkNames()).toEqual([]);
    await waitFor(() => expect(linkNames()).toEqual(["通知", "設定"]));
  });

  it("ログインしていなければ、リンクを出さず、ログイン画面へも移さない", async () => {
    usePathname.mockReturnValue("/help");
    replyGuest();
    renderHeader();

    await waitFor(() =>
      expect(screen.getByRole("banner")).toHaveAttribute("aria-busy", "false"),
    );
    expect(linkNames()).toEqual([]);
    expect(assign).not.toHaveBeenCalled();
    expect(reloadPage).not.toHaveBeenCalled();
  });

  it("ログイン画面では、ログイン中のユーザーを読まない", async () => {
    usePathname.mockReturnValue("/login");
    renderHeader();
    await returnToTab();

    expect(fetchMock).not.toHaveBeenCalled();
    expect(linkNames()).toEqual([]);
  });

  it("タブに戻ったら読み直し、同じ人なら新しい件数にする", async () => {
    replyViewer("user-1", 1);
    renderHeader();
    await screen.findByRole("link", { name: "通知、未読 1 件" });

    replyViewer("user-1", 2);
    await returnToTab();
    expect(
      await screen.findByRole("link", { name: "通知、未読 2 件" }),
    ).toBeVisible();
    expect(reloadPage).not.toHaveBeenCalled();
  });

  it("別のタブで別の人に替わっていたら、ページごと読み直す", async () => {
    replyViewer("user-1");
    renderHeader();
    await waitFor(() =>
      expect(screen.getByRole("banner")).toHaveAttribute("aria-busy", "false"),
    );

    replyViewer("user-2");
    await returnToTab();
    await waitFor(() => expect(reloadPage).toHaveBeenCalledTimes(1));
  });

  it("別のタブでログアウトしていたら、前の人のデータを残さないよう、ページごと移る", async () => {
    replyViewer("user-1");
    renderHeader();
    await waitFor(() =>
      expect(screen.getByRole("banner")).toHaveAttribute("aria-busy", "false"),
    );

    replyGuest();
    await returnToTab();
    await waitFor(() =>
      expect(assign).toHaveBeenCalledWith("/login?callbackUrl=%2Fcats"),
    );
    expect(reloadPage).not.toHaveBeenCalled();
  });

  it("ログインしていなくても見られるページで、別のタブでログアウトしていたら、ページを読み直す", async () => {
    usePathname.mockReturnValue("/help");
    replyViewer("user-1");
    renderHeader();
    await waitFor(() => expect(linkNames()).toEqual(["通知", "設定"]));

    replyGuest();
    await returnToTab();
    await waitFor(() => expect(reloadPage).toHaveBeenCalledTimes(1));
    expect(assign).not.toHaveBeenCalled();
  });

  it("何も読まないページでも、ログインしていなければログイン画面へ移す", async () => {
    usePathname.mockReturnValue("/settings");
    vi.stubGlobal("location", { ...window.location, pathname: "/settings" });
    replyGuest();
    renderHeader();

    await waitFor(() =>
      expect(assign).toHaveBeenCalledWith("/login?callbackUrl=%2Fsettings"),
    );
    expect(reloadPage).not.toHaveBeenCalled();
  });

  it("読み直しに通信で失敗しても、表示を続ける", async () => {
    replyViewer("user-1", 1);
    renderHeader();
    await screen.findByRole("link", { name: "通知、未読 1 件" });

    fetchMock.mockImplementation(async () => {
      throw new TypeError("Failed to fetch");
    });
    await returnToTab();
    expect(screen.getByRole("link", { name: "通知、未読 1 件" })).toBeVisible();
    expect(reloadPage).not.toHaveBeenCalled();
  });
});
