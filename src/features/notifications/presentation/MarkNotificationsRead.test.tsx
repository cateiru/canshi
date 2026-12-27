import { render, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { MarkNotificationsRead } from "./MarkNotificationsRead";

const refresh = vi.fn();

vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh }),
}));

const markRead = vi.fn();
vi.mock("@/features/graphql/presentation/client/useGraphqlMutation", () => ({
  useGraphqlMutation: () => markRead,
}));

describe("MarkNotificationsRead", () => {
  beforeEach(() => {
    markRead.mockReset();
    refresh.mockReset();
  });

  it("マウント後に既読にし、完了後に router.refresh() で表示を更新する", async () => {
    markRead.mockResolvedValue({});

    render(<MarkNotificationsRead ids={["n1", "n2"]} />);

    await waitFor(() => {
      expect(markRead).toHaveBeenCalledWith({ ids: ["n1", "n2"] });
    });
    await waitFor(() => {
      expect(refresh).toHaveBeenCalled();
    });
  });

  it("未読の通知が無ければ 既読にする書き込みをしない", async () => {
    render(<MarkNotificationsRead ids={[]} />);

    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(markRead).not.toHaveBeenCalled();
  });

  it("同じ id の組で再レンダーしても、重複して書き込まない", async () => {
    markRead.mockResolvedValue({});

    const { rerender } = render(<MarkNotificationsRead ids={["n1"]} />);
    await waitFor(() => {
      expect(markRead).toHaveBeenCalledTimes(1);
    });

    rerender(<MarkNotificationsRead ids={["n1"]} />);
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(markRead).toHaveBeenCalledTimes(1);
  });
});
