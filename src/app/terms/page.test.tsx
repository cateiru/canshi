import { screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useViewer } from "@/features/auth/presentation/ViewerProvider";
import {
  CONTACT_EMAIL,
  SERVICE_TERMINATION_NOTICE_DAYS,
} from "@/features/legal/constants";
import { TERMS_ARTICLES } from "@/features/legal/terms";
import { renderWithRouter } from "@/features/navigation/testing/renderWithRouter";
import { renderMeta } from "@/features/shared/testing/renderMeta";
import TermsPage, { meta } from "./page";

vi.mock("@/features/auth/presentation/ViewerProvider", () => ({
  useViewer: vi.fn(),
}));

function renderPage(callbackUrl?: string) {
  renderWithRouter(<TermsPage />, {
    url: `/terms?${new URLSearchParams(callbackUrl ? { callbackUrl } : {})}`,
  });
}

function breadcrumbLinks() {
  return within(
    screen.getByRole("navigation", { name: "パンくずリスト" }),
  ).getAllByRole("link");
}

describe("TermsPage の meta", () => {
  it("`?callbackUrl=` 付きの URL でも、クエリを除いた URL を canonical にする", () => {
    expect(renderMeta(meta, "/terms?callbackUrl=%2Fcats")).toContainEqual({
      tagName: "link",
      rel: "canonical",
      href: "https://canshi.app/terms",
    });
  });
});

describe("TermsPage", () => {
  beforeEach(() => {
    vi.mocked(useViewer).mockReturnValue({ viewer: null, isLoading: false });
  });

  it("条を並び順に番号を付けて表示する", () => {
    renderPage();

    expect(
      screen.getByRole("heading", { level: 1, name: "利用規約" }),
    ).toBeInTheDocument();
    const headings = screen
      .getAllByRole("heading", { level: 2 })
      .map((heading) => heading.textContent);
    expect(headings).toEqual([
      "2027年1月7日の改定",
      ...TERMS_ARTICLES.map(
        (article, index) => `第${index + 1}条（${article.title}）`,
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
    ).toHaveAttribute("href", "/terms/changes");
    expect(screen.getByText(/^改定日：/)).toHaveTextContent(
      "改定日：2027年1月7日",
    );
  });

  it("本サービスを終了するときの予告の日数を書く", () => {
    renderPage();

    const termination = screen.getByRole("region", {
      name: /本サービスの終了/,
    });
    expect(
      within(termination).getByText(
        new RegExp(`終了する日の ${SERVICE_TERMINATION_NOTICE_DAYS} 日前まで`),
      ),
    ).toBeInTheDocument();
  });

  it("退会はアカウント設定からできると書き、改定前の文は表示しない", () => {
    renderPage();

    const account = screen.getByRole("region", { name: /（アカウント）/ });
    expect(account).toHaveTextContent(
      "アカウント設定から、退会（アカウントの削除）できます",
    );
    expect(account).not.toHaveTextContent("退会を申し出る前に");
  });

  it("ログインできないときのメールでのお問い合わせ先を書く", () => {
    renderPage();

    const contact = screen.getByRole("region", { name: /（お問い合わせ）/ });
    expect(
      within(contact).getByRole("link", { name: CONTACT_EMAIL }),
    ).toHaveAttribute("href", `mailto:${CONTACT_EMAIL}`);
  });

  it("本サービスを引き継ぐときは、相手と日を前もって知らせると書く", () => {
    renderPage();

    const transfer = screen.getByRole("region", {
      name: /本サービスの引き継ぎ/,
    });
    expect(
      within(transfer).getByText(/引き継ぐ相手と引き継ぐ日を、その日より前に/),
    ).toBeInTheDocument();
  });

  it("制定日を表示する", () => {
    renderPage();

    expect(screen.getByText(/制定日/)).toHaveTextContent(
      /制定日：\d{4}年\d{1,2}月\d{1,2}日/,
    );
  });

  it("未ログインでは、ログイン後の遷移先を引き継いでログイン画面へ戻れる", () => {
    renderPage("/cats");

    const links = breadcrumbLinks();
    expect(links).toHaveLength(1);
    expect(links[0]).toHaveTextContent("ログイン");
    expect(links[0]).toHaveAttribute("href", "/login?callbackUrl=%2Fcats");
  });

  it("未ログインで外部の遷移先を渡されても、ログイン画面へは既定の遷移先で戻る", () => {
    renderPage("https://example.com");

    expect(breadcrumbLinks()[0]).toHaveAttribute("href", "/login");
  });

  it("ログイン中は、トップ・設定へ戻れる", () => {
    vi.mocked(useViewer).mockReturnValue({
      viewer: { id: "user-1", unreadNotificationCount: 0 },
      isLoading: false,
    });
    renderPage();

    expect(
      breadcrumbLinks().map((link) => [
        link.textContent,
        link.getAttribute("href"),
      ]),
    ).toEqual([
      ["トップ", "/cats"],
      ["設定", "/settings"],
    ]);
  });
});
