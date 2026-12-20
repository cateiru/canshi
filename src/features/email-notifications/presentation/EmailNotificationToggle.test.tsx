import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  addToast: vi.fn(),
  requestTestEmailAction: vi.fn(),
  setEmailNotificationEnabledAction: vi.fn(),
}));
vi.mock("@/components/ui", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/components/ui")>()),
  addToast: mocks.addToast,
}));
vi.mock("./actions", () => ({
  requestTestEmailAction: mocks.requestTestEmailAction,
  setEmailNotificationEnabledAction: mocks.setEmailNotificationEnabledAction,
}));

import { EmailNotificationToggle } from "./EmailNotificationToggle";

function checkbox() {
  return screen.getByRole("checkbox", { name: "メールでも受け取る" });
}

beforeEach(() => {
  vi.resetAllMocks();
  mocks.setEmailNotificationEnabledAction.mockResolvedValue({});
});

describe("EmailNotificationToggle", () => {
  it("オンにすると保存し、テストメールを送れるようになる", async () => {
    render(<EmailNotificationToggle defaultSelected={false} />);
    expect(
      screen.queryByRole("button", { name: "テストメールを送る" }),
    ).not.toBeInTheDocument();

    fireEvent.click(checkbox());

    expect(
      await screen.findByRole("button", { name: "テストメールを送る" }),
    ).toBeInTheDocument();
    expect(checkbox()).toBeChecked();
    expect(mocks.setEmailNotificationEnabledAction).toHaveBeenCalledWith(true);
  });

  it("保存に失敗したら、元のままにしてトーストで知らせる", async () => {
    mocks.setEmailNotificationEnabledAction.mockResolvedValue({
      error: "メールでの通知の設定に失敗しました",
    });
    render(<EmailNotificationToggle defaultSelected />);

    fireEvent.click(checkbox());

    await waitFor(() =>
      expect(mocks.addToast).toHaveBeenCalledWith({
        title: "メールでの通知の設定に失敗しました",
        color: "error",
      }),
    );
    expect(checkbox()).toBeChecked();
  });

  it("テストメールを予約すると、届く時刻をトーストで知らせる", async () => {
    mocks.requestTestEmailAction.mockResolvedValue({
      scheduledAt: new Date(2026, 11, 20, 18, 15).toISOString(),
    });
    render(<EmailNotificationToggle defaultSelected />);

    fireEvent.click(screen.getByRole("button", { name: "テストメールを送る" }));

    await waitFor(() =>
      expect(mocks.addToast).toHaveBeenCalledWith({
        title: expect.stringContaining("18:15ごろに届きます"),
        color: "success",
      }),
    );
  });
});
