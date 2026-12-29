import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SubmitRedirect } from "@/presentation/navigation/types";
import { AddCatalogFoodProductButton } from "./AddCatalogFoodProductButton";

const router = vi.hoisted(() => ({ replace: vi.fn(), back: vi.fn() }));
vi.mock("@/presentation/navigation/router", () => ({
  useRouter: () => router,
}));

const STICK = { size: { amountG: 14, unit: "本" }, label: "14g/本" };
const BAG = { size: { amountG: 1500, unit: null }, label: "1.5kg" };

beforeEach(() => {
  vi.clearAllMocks();
});

describe("AddCatalogFoodProductButton", () => {
  it("内容量の候補が複数あるときは、メニューで選んだ内容量で追加し、一覧へ移動する", async () => {
    const onAdd = vi.fn(
      async (): Promise<SubmitRedirect> => ({ redirectTo: "/food-products" }),
    );
    render(
      <AddCatalogFoodProductButton
        onAdd={onAdd}
        productName="ちゃおちゅーる"
        packageSizes={[STICK, BAG]}
      />,
    );

    const button = screen.getByRole("button", {
      name: "ちゃおちゅーるを追加する",
    });
    fireEvent.click(button);
    fireEvent.click(screen.getByRole("menuitem", { name: "1.5kg" }));

    await waitFor(() =>
      expect(router.replace).toHaveBeenCalledWith("/food-products"),
    );
    expect(onAdd).toHaveBeenCalledExactlyOnceWith(BAG.size);
    // 移動が終わるまでは、重ねて追加できない
    expect(button).toBeDisabled();
  });

  it("内容量の候補が 1 つのときは、メニューを開かずにその内容量で追加する", async () => {
    const onAdd = vi.fn(async (): Promise<SubmitRedirect> => ({}));
    render(
      <AddCatalogFoodProductButton
        onAdd={onAdd}
        productName="カリカリ"
        packageSizes={[BAG]}
      />,
    );

    const button = screen.getByRole("button", { name: "カリカリを追加する" });
    fireEvent.click(button);

    await waitFor(() =>
      expect(onAdd).toHaveBeenCalledExactlyOnceWith(BAG.size),
    );
    expect(screen.queryByRole("menu")).not.toBeInTheDocument();
    // 追加できなかったときは、画面に残って押し直せる
    await waitFor(() => expect(button).toBeEnabled());
    expect(router.replace).not.toHaveBeenCalled();
  });
});
