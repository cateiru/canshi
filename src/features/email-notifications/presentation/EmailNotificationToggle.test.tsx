import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { useState } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { GraphqlRequestError } from "@/features/graphql/presentation/client/request";

const mocks = vi.hoisted(() => ({
  addToast: vi.fn(),
  requestTestEmail: vi.fn(),
}));
vi.mock("@/components/ui", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/components/ui")>()),
  addToast: mocks.addToast,
}));
vi.mock("@/features/graphql/presentation/client/useGraphqlMutation", () => ({
  useGraphqlMutation: () => mocks.requestTestEmail,
}));

import { EmailNotificationToggle } from "./EmailNotificationToggle";

function checkbox() {
  return screen.getByRole("checkbox", { name: "メールでも受け取る" });
}

const pressTest = () =>
  fireEvent.click(screen.getByRole("button", { name: "テストメールを送る" }));

/** 保存できたら `isEnabled` が変わる、読み直す画面の代わり */
function StatefulToggle({ save }: { save: () => Promise<void> }) {
  const [isEnabled, setIsEnabled] = useState(false);
  return (
    <EmailNotificationToggle
      isEnabled={isEnabled}
      onChange={async (next) => {
        await save();
        setIsEnabled(next);
      }}
    />
  );
}

beforeEach(() => {
  vi.resetAllMocks();
});

describe("EmailNotificationToggle", () => {
  it("オンにすると、テストメールを送れるようになる", async () => {
    const save = vi.fn(async () => {});
    render(<StatefulToggle save={save} />);
    expect(
      screen.queryByRole("button", { name: "テストメールを送る" }),
    ).not.toBeInTheDocument();

    fireEvent.click(checkbox());

    expect(
      await screen.findByRole("button", { name: "テストメールを送る" }),
    ).toBeInTheDocument();
    expect(checkbox()).toBeChecked();
    expect(save).toHaveBeenCalledTimes(1);
  });

  it("保存しているあいだは押せず、保存できなければ元のままにする", async () => {
    render(<EmailNotificationToggle isEnabled onChange={async () => false} />);

    fireEvent.click(checkbox());

    expect(checkbox()).toBeDisabled();
    await waitFor(() => expect(checkbox()).toBeEnabled());
    expect(checkbox()).toBeChecked();
  });

  it("テストメールを予約すると、届く時刻をトーストで知らせる", async () => {
    mocks.requestTestEmail.mockResolvedValue({
      requestTestEmail: {
        scheduledAt: new Date(2026, 11, 20, 18, 15).toISOString(),
      },
    });
    render(<EmailNotificationToggle isEnabled onChange={async () => {}} />);

    pressTest();

    await waitFor(() =>
      expect(mocks.addToast).toHaveBeenCalledWith({
        title: expect.stringContaining("18:15ごろに届きます"),
        color: "success",
      }),
    );
  });

  it("テストメールを予約できなければ、理由をトーストで知らせる", async () => {
    mocks.requestTestEmail.mockRejectedValue(
      new GraphqlRequestError("先にメールをオンにしてください", "CONFLICT"),
    );
    render(<EmailNotificationToggle isEnabled onChange={async () => {}} />);

    pressTest();

    await waitFor(() =>
      expect(mocks.addToast).toHaveBeenCalledWith({
        title: "先にメールをオンにしてください",
        color: "error",
      }),
    );
  });
});
