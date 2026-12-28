import { screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { renderWithRouter } from "@/features/navigation/testing/renderWithRouter";
import { NotificationBadge } from "./NotificationBadge";

describe("NotificationBadge", () => {
  it("未読が無い場合は aria-label が「通知」のままになる", () => {
    renderWithRouter(<NotificationBadge unreadCount={0} />);

    expect(screen.getByRole("link", { name: "通知" })).toBeInTheDocument();
  });

  it("未読件数を aria-label に含め、スクリーンリーダーからも件数がわかるようにする", () => {
    renderWithRouter(<NotificationBadge unreadCount={3} />);

    expect(
      screen.getByRole("link", { name: "通知、未読 3 件" }),
    ).toBeInTheDocument();
  });

  it("99件を超える場合は 99+ と表示しつつ、実際の件数を aria-label に含める", () => {
    renderWithRouter(<NotificationBadge unreadCount={120} />);

    expect(
      screen.getByRole("link", { name: "通知、未読 120 件" }),
    ).toBeInTheDocument();
    expect(screen.getByText("99+")).toBeInTheDocument();
  });
});
