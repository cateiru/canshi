import { screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useViewer } from "@/features/auth/presentation/ViewerProvider";
import { NotFoundError } from "@/features/navigation/NotFoundError";
import { renderWithRouter } from "@/features/navigation/testing/renderWithRouter";
import { renderMeta } from "@/features/shared/testing/renderMeta";
import PrivacyChangesPage, { meta } from "./page";

vi.mock("@/features/auth/presentation/ViewerProvider", () => ({
  useViewer: vi.fn(),
}));

function renderPage({
  date,
  callbackUrl,
}: {
  date?: string;
  callbackUrl?: string;
} = {}) {
  renderWithRouter(<PrivacyChangesPage params={{ date }} />, {
    url: `/privacy/changes?${new URLSearchParams(callbackUrl ? { callbackUrl } : {})}`,
  });
}

function breadcrumbHrefs() {
  return within(screen.getByRole("navigation", { name: "パンくずリスト" }))
    .getAllByRole("link")
    .map((link) => link.getAttribute("href"));
}

describe("PrivacyChangesPage", () => {
  beforeEach(() => {
    vi.mocked(useViewer).mockReturnValue({ viewer: null, isLoading: false });
  });

  it("改定前の文が検索結果に出ないよう、検索の対象にしない", () => {
    expect(renderMeta(meta, "/privacy/changes")).toContainEqual({
      name: "robots",
      content: "noindex",
    });
  });

  it("改定前と改定後の文を表示する", async () => {
    renderPage();

    expect(
      screen.getByRole("heading", {
        level: 1,
        name: "プライバシーポリシーの差分",
      }),
    ).toBeInTheDocument();
    const lines = screen
      .getAllByRole("listitem")
      .map((line) => line.textContent);
    expect(lines).toContain(
      "−改定前：Cloudflare（米国の Cloudflare, Inc.）：サーバー、データベース、写真などのファイルの保存、ログインのコードのメールの送信、通信の保護と記録",
    );
    expect(lines).toContain(
      "＋改定後：Cloudflare（米国の Cloudflare, Inc.）：サーバー、データベース、写真などのファイルの保存、ログインのコードと通知のメールの送信、通信の保護と記録",
    );
  });

  it("未ログインでは、ログイン後の遷移先を引き継いで、ログイン画面とプライバシーポリシーへ戻れる", async () => {
    renderPage({ callbackUrl: "/cats" });

    expect(breadcrumbHrefs()).toEqual([
      "/login?callbackUrl=%2Fcats",
      "/privacy?callbackUrl=%2Fcats",
    ]);
  });

  it("ログイン中は、トップ・設定・プライバシーポリシーへ戻れる", async () => {
    vi.mocked(useViewer).mockReturnValue({
      viewer: { id: "user-1", unreadNotificationCount: 0 },
      isLoading: false,
    });
    renderPage();

    expect(breadcrumbHrefs()).toEqual(["/cats", "/settings", "/privacy"]);
  });

  it("日付を付けた URL では、その日から適用する改定を表示する", async () => {
    renderPage({ date: "2026-12-28" });

    expect(
      screen.getByRole("navigation", { name: "表示する改定" }),
    ).toHaveTextContent("2026年12月28日");
  });

  it("改定のない日付の URL は 404 にする", () => {
    vi.spyOn(console, "error").mockImplementation(() => {});

    expect(() => renderPage({ date: "2026-12-10" })).toThrow(NotFoundError);
  });
});
