import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { addToast } from "@/components/ui";
import type { HouseholdNameFormState } from "./actions";
import { HouseholdNameForm } from "./HouseholdNameForm";

vi.mock("@/components/ui", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/components/ui")>()),
  addToast: vi.fn(),
}));

describe("HouseholdNameForm", () => {
  afterEach(() => {
    vi.mocked(addToast).mockClear();
  });

  it("保存できたら、ボタンの下ではなくトーストで知らせ、入力した名前のまま表示する", async () => {
    const action = vi.fn(
      async (
        _state: HouseholdNameFormState,
        _formData: FormData,
      ): Promise<HouseholdNameFormState> => ({
        message: "家の名前を保存しました",
      }),
    );
    render(<HouseholdNameForm action={action} defaultName="はじめの家" />);
    const nameField = screen.getByRole("textbox", { name: "家の名前" });

    fireEvent.change(nameField, { target: { value: "あたらしい家" } });
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "保存する" }));
    });

    await waitFor(() =>
      expect(addToast).toHaveBeenCalledWith({
        title: "家の名前を保存しました",
        color: "success",
      }),
    );
    expect(action.mock.calls[0]?.[1].get("name")).toBe("あたらしい家");
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
    await waitFor(() =>
      expect(screen.getByRole("button", { name: "保存する" })).toBeEnabled(),
    );
    expect(nameField).toHaveValue("あたらしい家");
  });

  it("保存できなかったときは、トーストを出さずに入力欄の下にエラーを表示する", async () => {
    const action = vi.fn(
      async (
        _state: HouseholdNameFormState,
        _formData: FormData,
      ): Promise<HouseholdNameFormState> => ({
        fieldErrors: { name: ["家の名前を入力してください"] },
      }),
    );
    render(<HouseholdNameForm action={action} defaultName="はじめの家" />);

    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "保存する" }));
    });

    expect(
      await screen.findByText("家の名前を入力してください"),
    ).toBeInTheDocument();
    expect(addToast).not.toHaveBeenCalled();
  });
});
