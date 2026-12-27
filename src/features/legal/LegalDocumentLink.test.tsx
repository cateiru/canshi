import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useSearchParams } from "@/features/navigation/router";
import { LegalDocumentLink } from "./LegalDocumentLink";

vi.mock("@/features/navigation/router", () => ({
  useSearchParams: vi.fn(),
}));

function mockSearchParams(query: string) {
  vi.mocked(useSearchParams).mockReturnValue(
    new URLSearchParams(query) as unknown as ReturnType<typeof useSearchParams>,
  );
}

describe("LegalDocumentLink", () => {
  beforeEach(() => {
    mockSearchParams("");
  });

  it("開いているページのログイン後の遷移先を、リンク先に引き継ぐ", () => {
    mockSearchParams("callbackUrl=%2Fnotifications");
    render(
      <LegalDocumentLink href="/privacy">
        プライバシーポリシー
      </LegalDocumentLink>,
    );

    expect(
      screen.getByRole("link", { name: "プライバシーポリシー" }),
    ).toHaveAttribute("href", "/privacy?callbackUrl=%2Fnotifications");
  });

  it("遷移先がなければ、そのままのリンクにする", () => {
    render(<LegalDocumentLink href="/terms">利用規約</LegalDocumentLink>);

    expect(screen.getByRole("link", { name: "利用規約" })).toHaveAttribute(
      "href",
      "/terms",
    );
  });

  it("ほかのサイトへの遷移先は引き継がない", () => {
    mockSearchParams("callbackUrl=https%3A%2F%2Fexample.com");
    render(<LegalDocumentLink href="/terms">利用規約</LegalDocumentLink>);

    expect(screen.getByRole("link", { name: "利用規約" })).toHaveAttribute(
      "href",
      "/terms",
    );
  });
});
