import { render, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { getCurrentUser } from "@/features/auth/presentation/session";
import PrivacyChangesPage, { metadata } from "./page";

vi.mock("@/features/auth/presentation/session", () => ({
  getCurrentUser: vi.fn(),
}));

type CurrentUser = Awaited<ReturnType<typeof getCurrentUser>>;

async function renderPage({
  date,
  callbackUrl,
}: {
  date?: string[];
  callbackUrl?: string;
} = {}) {
  render(
    await PrivacyChangesPage({
      params: Promise.resolve({ date }),
      searchParams: Promise.resolve({ callbackUrl }),
    }),
  );
}

function breadcrumbHrefs() {
  return within(screen.getByRole("navigation", { name: "パンくずリスト" }))
    .getAllByRole("link")
    .map((link) => link.getAttribute("href"));
}

describe("PrivacyChangesPage", () => {
  beforeEach(() => {
    vi.mocked(getCurrentUser).mockResolvedValue(null);
  });

  it("改定前の文が検索結果に出ないよう、検索の対象にしない", () => {
    expect(metadata.robots).toEqual({ index: false });
  });

  it("改定前と改定後の文を表示する", async () => {
    await renderPage();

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
    await renderPage({ callbackUrl: "/cats" });

    expect(breadcrumbHrefs()).toEqual([
      "/login?callbackUrl=%2Fcats",
      "/privacy?callbackUrl=%2Fcats",
    ]);
  });

  it("ログイン中は、トップ・設定・プライバシーポリシーへ戻れる", async () => {
    vi.mocked(getCurrentUser).mockResolvedValue({
      id: "user-1",
    } as NonNullable<CurrentUser>);
    await renderPage();

    expect(breadcrumbHrefs()).toEqual(["/cats", "/settings", "/privacy"]);
  });

  it("日付を付けた URL では、その日から適用する改定を表示する", async () => {
    await renderPage({ date: ["2026-12-28"] });

    expect(
      screen.getByRole("navigation", { name: "表示する改定" }),
    ).toHaveTextContent("2026年12月28日");
  });

  it.each([[["2026-12-10"]], [["2026-12-28", "other"]]])(
    "改定のない URL（%j）は 404 にする",
    async (date) => {
      await expect(renderPage({ date })).rejects.toThrow("NEXT_HTTP_ERROR");
    },
  );
});
