import { screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useViewer } from "@/features/auth/presentation/ViewerProvider";
import { CONTACT_EMAIL } from "@/features/legal/constants";
import { PRIVACY_SECTIONS } from "@/features/legal/privacy";
import { renderWithRouter } from "@/features/navigation/testing/renderWithRouter";
import { renderMeta } from "@/features/shared/testing/renderMeta";
import PrivacyPage, { meta } from "./page";

vi.mock("@/features/auth/presentation/ViewerProvider", () => ({
  useViewer: vi.fn(),
}));

function renderPage(callbackUrl?: string) {
  renderWithRouter(<PrivacyPage />, {
    url: `/privacy?${new URLSearchParams(callbackUrl ? { callbackUrl } : {})}`,
  });
}

function breadcrumbLinks() {
  return within(
    screen.getByRole("navigation", { name: "パンくずリスト" }),
  ).getAllByRole("link");
}

describe("PrivacyPage の meta", () => {
  it("`?callbackUrl=` 付きの URL でも、クエリを除いた URL を canonical にする", () => {
    expect(renderMeta(meta, "/privacy?callbackUrl=%2Fcats")).toContainEqual({
      tagName: "link",
      rel: "canonical",
      href: "https://canshi.app/privacy",
    });
  });
});

describe("PrivacyPage", () => {
  beforeEach(() => {
    vi.mocked(useViewer).mockReturnValue({ viewer: null, isLoading: false });
  });

  it("節を並び順に「N. 見出し」で表示する", () => {
    renderPage();

    expect(
      screen.getByRole("heading", { level: 1, name: "プライバシーポリシー" }),
    ).toBeInTheDocument();
    expect(
      screen
        .getAllByRole("heading", { level: 2 })
        .map((heading) => heading.textContent),
    ).toEqual([
      "2027年1月7日の改定",
      ...PRIVACY_SECTIONS.map(
        (section, index) => `${index + 1}. ${section.title}`,
      ),
    ]);
  });

  it("最後の改定の適用を始める日を表示し、差分のページへ移動できる", () => {
    renderPage();

    const amendment = screen.getByRole("region", { name: /の改定$/ });
    expect(
      within(amendment).getByText(/この日より前は、改定前の内容を適用します/),
    ).toHaveTextContent("2027年1月7日から適用します");
    expect(
      within(amendment).getByRole("link", {
        name: "改定前と改定後の差分を見る",
      }),
    ).toHaveAttribute("href", "/privacy/changes");
    expect(screen.getByText(/^制定日：/)).toHaveTextContent(
      "制定日：2026年12月10日",
    );
    expect(screen.getByText(/^改定日：/)).toHaveTextContent(
      "改定日：2027年1月7日",
    );
  });

  it("本文には、改定後の文だけを表示する", () => {
    renderPage();

    const cookies = screen.getByRole("region", { name: /アクセス解析$/ });
    expect(cookies).toHaveTextContent(
      "本サービスは、Cookie を、ログインの状態を保つこと、ログインの途中の一時的な情報、はじめてガイドの進み具合に使います。",
    );
    expect(cookies).not.toHaveTextContent("見た目の設定");
  });

  it("開示などの請求は、お問い合わせとメールで受け付けると書く", () => {
    renderPage();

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

  it("未ログインでは、ログイン後の遷移先を引き継いでログイン画面へ戻れる", () => {
    renderPage("/cats");

    const links = breadcrumbLinks();
    expect(links).toHaveLength(1);
    expect(links[0]).toHaveAttribute("href", "/login?callbackUrl=%2Fcats");
  });

  it("ログイン中は、トップ・設定へ戻れる", () => {
    vi.mocked(useViewer).mockReturnValue({
      viewer: { id: "user-1", unreadNotificationCount: 0 },
      isLoading: false,
    });
    renderPage();

    expect(breadcrumbLinks().map((link) => link.getAttribute("href"))).toEqual([
      "/cats",
      "/settings",
    ]);
  });
});
