import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { addToast } from "@/components/ui";
import { HouseholdNameForm } from "./HouseholdNameForm";
import type { HouseholdFormState } from "./saveHousehold";

vi.mock("@/components/ui", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/components/ui")>()),
  addToast: vi.fn(),
}));

function mockAction(state: HouseholdFormState) {
  return vi.fn(async (_formData: FormData) => state);
}

describe("HouseholdNameForm", () => {
  afterEach(() => {
    vi.mocked(addToast).mockClear();
  });

  it("保存できたら、ボタンの下ではなくトーストで知らせ、入力した名前のまま表示する", async () => {
    const action = mockAction({});
    render(<HouseholdNameForm action={action} name="はじめの家" />);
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
    expect(action.mock.calls[0]?.[0].get("name")).toBe("あたらしい家");
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
    await waitFor(() =>
      expect(screen.getByRole("button", { name: "保存する" })).toBeEnabled(),
    );
    expect(nameField).toHaveValue("あたらしい家");
  });

  it("保存できなかったときは、トーストを出さずに入力欄の下にエラーを表示する", async () => {
    const action = mockAction({
      fieldErrors: { name: ["家の名前を入力してください"] },
    });
    render(<HouseholdNameForm action={action} name="はじめの家" />);

    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "保存する" }));
    });

    expect(
      await screen.findByText("家の名前を入力してください"),
    ).toBeInTheDocument();
    expect(addToast).not.toHaveBeenCalled();
  });

  it("読み直して名前が変わったら、入力する前なら新しい名前を出し、入力していれば残す", () => {
    const form = (name: string) => (
      <HouseholdNameForm action={mockAction({})} name={name} />
    );
    const { rerender } = render(form("前に読んだ名前"));
    const nameField = screen.getByRole("textbox", { name: "家の名前" });

    rerender(form("今の名前"));
    expect(nameField).toHaveValue("今の名前");

    fireEvent.change(nameField, { target: { value: "入力した名前" } });
    rerender(form("ほかの人が変えた名前"));
    expect(nameField).toHaveValue("入力した名前");
  });
});
