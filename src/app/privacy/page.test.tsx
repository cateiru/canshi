import { render, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { getCurrentUser } from "@/features/auth/presentation/session";
import { CONTACT_EMAIL } from "@/features/legal/constants";
import { PRIVACY_SECTIONS } from "@/features/legal/privacy";
import PrivacyPage, { metadata } from "./page";

vi.mock("@/features/auth/presentation/session", () => ({
  getCurrentUser: vi.fn(),
}));

type CurrentUser = Awaited<ReturnType<typeof getCurrentUser>>;

async function renderPage(callbackUrl?: string) {
  render(await PrivacyPage({ searchParams: Promise.resolve({ callbackUrl }) }));
}

function breadcrumbLinks() {
  return within(
    screen.getByRole("navigation", { name: "パンくずリスト" }),
  ).getAllByRole("link");
}

describe("PrivacyPage の metadata", () => {
  it("`?callbackUrl=` 付きの URL でも、クエリを除いた URL を canonical にする", () => {
    expect(metadata.alternates).toEqual({ canonical: "./" });
  });
});

describe("PrivacyPage", () => {
  beforeEach(() => {
    vi.mocked(getCurrentUser).mockResolvedValue(null);
  });

  it("節を並び順に「N. 見出し」で表示する", async () => {
    await renderPage();

    expect(
      screen.getByRole("heading", { level: 1, name: "プライバシーポリシー" }),
    ).toBeInTheDocument();
    expect(
      screen
        .getAllByRole("heading", { level: 2 })
        .map((heading) => heading.textContent),
    ).toEqual([
      "2026年12月28日の改定",
      ...PRIVACY_SECTIONS.map(
        (section, index) => `${index + 1}. ${section.title}`,
      ),
    ]);
  });

  it("最後の改定の適用を始める日と、改定前と改定後の差分を表示する", async () => {
    await renderPage();

    const amendment = screen.getByRole("region", { name: /の改定$/ });
    expect(
      within(amendment).getByText(/この日より前は、改定前の内容を適用します/),
    ).toHaveTextContent("2026年12月28日から適用します");
    // 差分は <details> で閉じてある
    const diff = within(amendment).getByRole("group");
    expect(diff).not.toHaveAttribute("open");
    const lines = within(diff)
      .getAllByRole("listitem", { hidden: true })
      .map((line) => line.textContent);
    expect(lines).toContain(
      "−改定前：Cloudflare（米国の Cloudflare, Inc.）：サーバー、データベース、写真などのファイルの保存、ログインのコードのメールの送信、通信の保護と記録",
    );
    expect(lines).toContain(
      "＋改定後：Cloudflare（米国の Cloudflare, Inc.）：サーバー、データベース、写真などのファイルの保存、ログインのコードと通知のメールの送信、通信の保護と記録",
    );
    expect(screen.getByText(/^制定日：/)).toHaveTextContent(
      "制定日：2026年12月10日",
    );
    expect(screen.getByText(/^改定日：/)).toHaveTextContent(
      "改定日：2026年12月28日",
    );
  });

  it("本文には、改定後の文だけを表示する", async () => {
    await renderPage();

    const analytics = screen.getByRole("region", { name: /アクセス解析$/ });
    expect(analytics).toHaveTextContent(
      "ログインして使うアプリ（canshi.app）では、アクセス解析のツールを使っていません。",
    );
    expect(analytics).not.toHaveTextContent("本サービスは、今は");
  });

  it("開示などの請求は、お問い合わせとメールで受け付けると書く", async () => {
    await renderPage();

    const requests = screen.getByRole("region", {
      name: /開示・訂正・利用停止などの請求/,
    });
    expect(
      within(requests).getByRole("link", { name: "お問い合わせ" }),
    ).toHaveAttribute("href", "/contact");
    expect(
      within(requests).getByRole("link", { name: CONTACT_EMAIL }),
    ).toHaveAttribute("href", `mailto:${CONTACT_EMAIL}`);
  });

  it("未ログインでは、ログイン後の遷移先を引き継いでログイン画面へ戻れる", async () => {
    await renderPage("/cats");

    const links = breadcrumbLinks();
    expect(links).toHaveLength(1);
    expect(links[0]).toHaveAttribute("href", "/login?callbackUrl=%2Fcats");
  });

  it("ログイン中は、トップ・設定へ戻れる", async () => {
    vi.mocked(getCurrentUser).mockResolvedValue({
      id: "user-1",
    } as NonNullable<CurrentUser>);
    await renderPage();

    expect(breadcrumbLinks().map((link) => link.getAttribute("href"))).toEqual([
      "/home",
      "/settings",
    ]);
  });
});
