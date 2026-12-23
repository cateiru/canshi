import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { FoodProduct } from "@/db/schema";
import type { FeedingPresetFormState } from "./actions";
import { FeedingPresetForm } from "./FeedingPresetForm";

// useSubmitActionState が使う App Router のフックをテスト用に差し替える
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), back: vi.fn() }),
}));

const foodProduct: FoodProduct = {
  id: "food-1",
  householdId: "household-1",
  name: "カリカリ",
  manufacturer: null,
  amountUnit: "g",
  kcalPer100g: 380,
  packageAmountG: 1500,
  packageUnit: null,
  nutritionType: "general",
  textureType: "dry",
  lifeStages: [],
  targetBreed: null,
  catalogFoodProductId: null,
  createdAt: new Date("2026-09-30T00:00:00Z"),
  updatedAt: new Date("2026-09-30T00:00:00Z"),
  archivedAt: null,
};

function renderForm() {
  return render(
    <FeedingPresetForm
      action={vi.fn(async (): Promise<FeedingPresetFormState> => ({}))}
      foodProducts={[foodProduct]}
      foodProductImageUrls={{}}
      households={[{ id: "household-1", name: "うち" }]}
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
});
