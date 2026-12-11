import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { addToast } from "@/components/ui";
import { InquiryCloseActions } from "./InquiryCloseActions";

vi.mock("@/components/ui", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/components/ui")>()),
  addToast: vi.fn(),
}));

describe("InquiryCloseActions", () => {
  afterEach(() => {
    vi.mocked(addToast).mockClear();
  });

  it("確認してから解決済みにする", async () => {
    const action = vi.fn().mockResolvedValue({});
    render(<InquiryCloseActions action={action} />);

    fireEvent.click(screen.getByRole("button", { name: "解決済みにする" }));
    const dialog = screen.getByRole("dialog", { name: "解決済みにしますか？" });
    expect(dialog).toHaveTextContent("元には戻せません");
    expect(action).not.toHaveBeenCalled();

    fireEvent.click(
      within(dialog).getByRole("button", { name: "解決済みにする" }),
    );

    await waitFor(() =>
      expect(addToast).toHaveBeenCalledWith({
        title: "解決済みにしました",
        color: "success",
      }),
    );
    expect(action).toHaveBeenCalledWith("resolved");
  });

  it("確認してからクローズする", async () => {
    const action = vi.fn().mockResolvedValue({});
    render(<InquiryCloseActions action={action} />);

    fireEvent.click(screen.getByRole("button", { name: "クローズする" }));
    const dialog = screen.getByRole("dialog", { name: "クローズしますか？" });
    fireEvent.click(
      within(dialog).getByRole("button", { name: "クローズする" }),
    );

    await waitFor(() =>
      expect(addToast).toHaveBeenCalledWith({
        title: "クローズしました",
        color: "success",
      }),
    );
    expect(action).toHaveBeenCalledWith("closed");
  });

  it("キャンセルすると終えない", () => {
    const action = vi.fn();
    render(<InquiryCloseActions action={action} />);

    fireEvent.click(screen.getByRole("button", { name: "解決済みにする" }));
    fireEvent.click(screen.getByRole("button", { name: "キャンセル" }));

    expect(action).not.toHaveBeenCalled();
  });

  it("終えられなかったときは理由を伝える", async () => {
    const action = vi.fn().mockResolvedValue({
      error: "このお問い合わせは、すでに解決済みになっています",
    });
    render(<InquiryCloseActions action={action} />);

    fireEvent.click(screen.getByRole("button", { name: "クローズする" }));
    fireEvent.click(
      within(screen.getByRole("dialog")).getByRole("button", {
        name: "クローズする",
      }),
    );

    await waitFor(() =>
      expect(addToast).toHaveBeenCalledWith({
        title: "このお問い合わせは、すでに解決済みになっています",
        color: "error",
      }),
    );
  });
});
