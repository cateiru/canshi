import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { FoodProductOption } from "@/features/food-products/presentation/foodProductView";
import type { GraphqlFormState } from "@/features/graphql/presentation/client/useGraphqlMutation";
import { FeedingPresetForm } from "./FeedingPresetForm";

// useSubmitActionState が使う App Router のフックをテスト用に差し替える
vi.mock("@/features/navigation/router", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), back: vi.fn() }),
}));

const foodProduct: FoodProductOption = {
  id: "food-1",
  name: "カリカリ",
  amountUnit: "g",
  packageAmountG: 500,
  packageUnit: null,
  isArchived: false,
  thumbnailUrl: undefined,
};

function renderForm(state: GraphqlFormState = {}) {
  return render(
    <FeedingPresetForm
      action={vi.fn(async () => state)}
      households={[
        { id: "household-1", name: "うち", foodProducts: [foodProduct] },
      ]}
      submitLabel="登録する"
    />,
  );
}

describe("FeedingPresetForm", () => {
  it("「商品を追加する」で足した商品だけを、広げながら出す", () => {
    const { container } = renderForm();
    expect(container.querySelector("[data-added]")).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "商品を追加する" }));

    const added = container.querySelectorAll<HTMLElement>("[data-added]");
    expect(added).toHaveLength(1);
    expect(
      within(added[0]).getByRole("group", { name: "商品 2" }),
    ).toBeInTheDocument();
  });

  it("記録方法は折りたたまず、最初から選べる", () => {
    renderForm();

    expect(screen.getByRole("radio", { name: "厳格モード" })).toBeChecked();
    expect(
      screen.queryByRole("button", { name: "記録方法" }),
    ).not.toBeInTheDocument();
  });

  it("あいまいモードでは、基準量と増減率を入力でき、推定した量を出す", () => {
    renderForm();
    expect(screen.queryByLabelText(/基準量/)).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("radio", { name: "あいまいモード" }));
    expect(screen.getByLabelText("与える量の増減率（%）")).toHaveValue(5);
    expect(screen.getByLabelText("残した量の増減率（%）")).toHaveValue(5);
    fireEvent.change(screen.getByLabelText(/^基準量（g）/), {
      target: { value: "50" },
    });
    fireEvent.click(screen.getByRole("radio", { name: "多め" }));

    expect(screen.getByText("推定: 与える量 52.5g")).toBeInTheDocument();
  });

  it("商品ごとのエラーを、その商品の入力欄に出す", async () => {
    renderForm({
      fieldErrors: {
        "items.1.givenAmountG": ["与える量を入力してください"],
        items: ["選択された商品は保管庫にあります"],
      },
    });
    fireEvent.click(screen.getByRole("button", { name: "商品を追加する" }));
    fireEvent.submit(
      screen
        .getByRole("button", { name: "登録する" })
        .closest("form") as Element,
    );

    const second = screen.getByRole("group", { name: "商品 2" });
    expect(
      await within(second).findByText("与える量を入力してください"),
    ).toBeVisible();
    expect(
      within(screen.getByRole("group", { name: "商品 1" })).queryByText(
        "与える量を入力してください",
      ),
    ).not.toBeInTheDocument();
    expect(screen.getByText("選択された商品は保管庫にあります")).toBeVisible();
  });
});
