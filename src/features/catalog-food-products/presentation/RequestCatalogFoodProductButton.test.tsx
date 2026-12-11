import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { addToast } from "@/components/ui";
import type { RequestCatalogFoodProductState } from "./actions";
import { RequestCatalogFoodProductButton } from "./RequestCatalogFoodProductButton";

vi.mock("@/components/ui", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/components/ui")>()),
  addToast: vi.fn(),
}));

function renderButton(result: RequestCatalogFoodProductState) {
  const action = vi.fn(
    async (
      _state: RequestCatalogFoodProductState,
      _formData: FormData,
    ): Promise<RequestCatalogFoodProductState> => result,
  );
  render(
    <RequestCatalogFoodProductButton
      action={action}
      searchQuery="q=%E3%81%BE%E3%81%90%E3%82%8D"
      isRequested={false}
    />,
  );
  return action;
}

async function pressRequest() {
  await act(async () => {
    fireEvent.click(
      screen.getByRole("button", { name: "この条件でリクエストする" }),
    );
  });
}

describe("RequestCatalogFoodProductButton", () => {
  afterEach(() => {
    vi.mocked(addToast).mockClear();
  });

  it("リクエストできたら、トーストで知らせ、ボタンの代わりにリクエスト済みと表示する", async () => {
    const action = renderButton({ isRequested: true });

    await pressRequest();

    await waitFor(() =>
      expect(addToast).toHaveBeenCalledWith({
        title: "共通のごはん商品への追加をリクエストしました",
        color: "success",
      }),
    );
    expect(action.mock.calls[0]?.[1].get("searchQuery")).toBe(
      "q=%E3%81%BE%E3%81%90%E3%82%8D",
    );
    expect(
      screen.getByText(/この条件でリクエスト済みです/),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "この条件でリクエストする" }),
    ).not.toBeInTheDocument();
  });

  it("リクエストできなかったときは、ボタンの下ではなくトーストで理由を知らせる", async () => {
    renderButton({ error: "検索条件を入力してから、リクエストしてください" });

    await pressRequest();

    await waitFor(() =>
      expect(addToast).toHaveBeenCalledWith({
        title: "検索条件を入力してから、リクエストしてください",
        color: "error",
      }),
    );
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "この条件でリクエストする" }),
    ).toBeEnabled();
  });

  it("すでにリクエストしていたときは、ボタンを出さずにリクエスト済みと表示する", () => {
    render(
      <RequestCatalogFoodProductButton
        action={vi.fn()}
        searchQuery="q=a"
        isRequested
      />,
    );

    expect(
      screen.getByText(/この条件でリクエスト済みです/),
    ).toBeInTheDocument();
    expect(screen.queryByRole("button")).toBeNull();
    expect(addToast).not.toHaveBeenCalled();
  });
});
