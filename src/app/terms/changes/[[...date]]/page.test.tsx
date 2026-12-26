import { render, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { getCurrentUser } from "@/features/auth/presentation/session";
import TermsChangesPage, { metadata } from "./page";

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
    await TermsChangesPage({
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

describe("TermsChangesPage", () => {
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
        name: "利用規約の差分",
      }),
    ).toBeInTheDocument();
    const lines = screen
      .getAllByRole("listitem")
      .map((line) => line.textContent);
    expect(lines).toContain(
      "−改定前：ユーザーは、本サービスのお問い合わせから運営者に申し出ることで、退会（アカウントの削除）できます。",
    );
    expect(lines).toContain(
      "＋改定後：ユーザーは、本サービスのアカウント設定から、退会（アカウントの削除）できます。ログインできないときなどは、「お問い合わせ」に定める窓口から運営者に申し出ることもできます。",
    );
  });

  it("未ログインでは、ログイン後の遷移先を引き継いで、ログイン画面と利用規約へ戻れる", async () => {
    await renderPage({ callbackUrl: "/cats" });

    expect(breadcrumbHrefs()).toEqual([
      "/login?callbackUrl=%2Fcats",
      "/terms?callbackUrl=%2Fcats",
    ]);
  });

  it("ログイン中は、トップ・設定・利用規約へ戻れる", async () => {
    vi.mocked(getCurrentUser).mockResolvedValue({
      id: "user-1",
    } as NonNullable<CurrentUser>);
    await renderPage();

    expect(breadcrumbHrefs()).toEqual(["/cats", "/settings", "/terms"]);
  });

  it("日付を付けた URL では、その日から適用する改定を表示する", async () => {
    await renderPage({ date: ["2027-01-07"] });

    expect(
      screen.getByRole("navigation", { name: "表示する改定" }),
    ).toHaveTextContent("2027年1月7日");
  });

  it.each([[["2026-12-10"]], [["2027-01-07", "other"]]])(
    "改定のない URL（%j）は 404 にする",
    async (date) => {
      await expect(renderPage({ date })).rejects.toThrow("NEXT_HTTP_ERROR");
    },
  );
});
