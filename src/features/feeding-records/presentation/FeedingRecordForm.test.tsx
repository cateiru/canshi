import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { FoodProduct } from "@/db/schema";
import type { FeedingPresetWithItems } from "@/features/feeding-presets/infrastructure/queries";
import type { FeedingRecordFormState } from "./actions";
import { FeedingRecordForm } from "./FeedingRecordForm";

// useSubmitActionState が使う App Router のフックをテスト用に差し替える
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), back: vi.fn() }),
}));

function createFoodProduct(overrides: Partial<FoodProduct>): FoodProduct {
  return {
    id: "food-1",
    householdId: "household-1",
    name: "ちゃおちゅーる",
    manufacturer: null,
    amountUnit: "g",
    kcalPer100g: 40,
    packageAmountG: 14,
    packageUnit: "本",
    nutritionType: "general",
    textureType: "wet",
    lifeStages: [],
    targetBreed: null,
    catalogFoodProductId: null,
    createdAt: new Date("2026-09-30T00:00:00Z"),
    updatedAt: new Date("2026-09-30T00:00:00Z"),
    archivedAt: null,
    ...overrides,
  };
}

const action = vi.fn(async (): Promise<FeedingRecordFormState> => ({}));

/** 折りたたまれている「記録方法」を開く */
function openFeedingMode() {
  fireEvent.click(screen.getByRole("button", { name: "記録方法" }));
}

/** 折りたたまれていても送られる、基準量・増減率の値 */
function submittedValues(container: HTMLElement) {
  return Object.fromEntries(
    [
      ...container.querySelectorAll<HTMLInputElement>(
        'input[name$="baseAmount"], input[name$="Rate"]',
      ),
    ].map((input) => [input.name, input.value]),
  );
}

describe("FeedingRecordForm", () => {
  it("選択中の商品の内容量を単位つきで表示する", () => {
    render(
      <FeedingRecordForm
        action={action}
        foodProducts={[createFoodProduct({})]}
        foodProductImageUrls={{}}
        recentlyUsedFoodProductIds={[]}
        presets={[]}
        submitLabel="記録する"
      />,
    );

    expect(screen.getByText("内容量: 14g/本")).toBeInTheDocument();
  });

  it("記録がもともと使っている保管庫の商品は、保管庫とわかる名前で選んだままにし、足した行には選ばない", () => {
    render(
      <FeedingRecordForm
        action={action}
        foodProducts={[
          createFoodProduct({
            id: "food-archived",
            name: "キトン",
            archivedAt: new Date("2026-10-05T00:00:00Z"),
          }),
          createFoodProduct({}),
        ]}
        foodProductImageUrls={{}}
        recentlyUsedFoodProductIds={[]}
        presets={[]}
        feedingRecord={{
          id: "record-1",
          catId: "tama",
          occurredAt: new Date("2026-10-01T08:00:00Z"),
          mode: "strict",
          givenAmountRate: null,
          leftoverRate: null,
          memo: null,
          items: [
            {
              id: "item-1",
              foodProductId: "food-archived",
              foodProductName: "キトン",
              amountUnit: "g",
              givenAmountG: 20,
              leftoverAmountG: 0,
              estimatedIntakeG: 20,
              estimatedKcal: 80,
              givenAmountLevel: null,
              leftoverLevel: null,
              baseAmount: null,
            },
          ],
        }}
        submitLabel="更新する"
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: "商品を追加する" }));

    const selected = (name: string) =>
      within(screen.getByRole("group", { name })).getByRole("button", {
        name: /商品$/,
      });
    expect(selected("商品 1")).toHaveTextContent("キトン（保管庫）");
    expect(selected("商品 2")).toHaveTextContent("ちゃおちゅーる");
  });

  it("単位のない商品は商品全体の内容量を表示する", () => {
    render(
      <FeedingRecordForm
        action={action}
        foodProducts={[
          createFoodProduct({
            name: "カリカリ",
            packageAmountG: 1500,
            packageUnit: null,
          }),
        ]}
        foodProductImageUrls={{}}
        recentlyUsedFoodProductIds={[]}
        presets={[]}
        submitLabel="記録する"
      />,
    );

    expect(screen.getByText("内容量: 1.5kg")).toBeInTheDocument();
  });

  it("既定は厳格モードで、記録方法を折りたたみ、グラム単位の入力欄を表示する", () => {
    render(
      <FeedingRecordForm
        action={action}
        foodProducts={[createFoodProduct({})]}
        foodProductImageUrls={{}}
        recentlyUsedFoodProductIds={[]}
        presets={[]}
        submitLabel="記録する"
      />,
    );

    const trigger = screen.getByRole("button", { name: "記録方法" });
    expect(trigger).toHaveAttribute("aria-expanded", "false");
    expect(trigger).toHaveAccessibleDescription("厳格モード");
    expect(
      screen.queryByRole("radio", { name: "厳格モード" }),
    ).not.toBeInTheDocument();
    expect(screen.getByLabelText(/与えた量（g）/)).toBeInTheDocument();

    openFeedingMode();

    expect(trigger).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByRole("radio", { name: "厳格モード" })).toBeChecked();
  });

  it("記録方法の「?」から、記録方法のヘルプを開ける", () => {
    render(
      <FeedingRecordForm
        action={action}
        foodProducts={[createFoodProduct({})]}
        foodProductImageUrls={{}}
        recentlyUsedFoodProductIds={[]}
        presets={[]}
        submitLabel="記録する"
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: "記録方法のヘルプ" }));

    expect(
      screen.getByRole("link", {
        name: "「厳格モード」「あいまいモード」とは？",
      }),
    ).toHaveAttribute("href", "/help/feeding-modes");
    // 「?」は見出しの行を押せる範囲の手前にあり、押しても記録方法は開かない
    expect(screen.getByRole("button", { name: "記録方法" })).toHaveAttribute(
      "aria-expanded",
      "false",
    );
  });

  it("プリセットを記録方法より前に並べる", () => {
    render(
      <FeedingRecordForm
        action={action}
        foodProducts={[createFoodProduct({})]}
        foodProductImageUrls={{}}
        recentlyUsedFoodProductIds={[]}
        presets={[]}
        presetHouseholdId="household-1"
        submitLabel="記録する"
      />,
    );

    expect(
      screen.getAllByRole("heading").map((heading) => heading.textContent),
    ).toEqual(["食事の日時", "プリセット", "記録方法"]);
  });

  it("ml の商品は、内容量と与えた量・残した量を ml で表示する", () => {
    render(
      <FeedingRecordForm
        action={action}
        foodProducts={[
          createFoodProduct({
            name: "ねこのミルク",
            amountUnit: "ml",
            packageAmountG: 200,
            packageUnit: null,
          }),
        ]}
        foodProductImageUrls={{}}
        recentlyUsedFoodProductIds={[]}
        presets={[]}
        submitLabel="記録する"
      />,
    );

    expect(screen.getByText("内容量: 200ml")).toBeInTheDocument();
    expect(screen.getByLabelText(/与えた量（ml）/)).toBeInTheDocument();
    expect(screen.getByLabelText(/残した量（ml）/)).toBeInTheDocument();
  });

  it("あいまいモードに切り替えると、段階での入力欄に置き換わる", () => {
    const { container } = render(
      <FeedingRecordForm
        action={action}
        foodProducts={[createFoodProduct({})]}
        foodProductImageUrls={{}}
        recentlyUsedFoodProductIds={[]}
        presets={[]}
        submitLabel="記録する"
      />,
    );

    openFeedingMode();
    fireEvent.click(screen.getByRole("radio", { name: "あいまいモード" }));

    expect(screen.queryByLabelText(/与えた量（g）/)).not.toBeInTheDocument();
    const given = screen.getByRole("radiogroup", { name: "与えた量" });
    expect(within(given).getByRole("radio", { name: "普通" })).toBeChecked();
    const leftover = screen.getByRole("radiogroup", { name: "残した量" });
    expect(within(leftover).getByRole("radio", { name: "完食" })).toBeChecked();
    expect(
      container.querySelector<HTMLInputElement>('input[name="mode"]')?.value,
    ).toBe("approximate");
  });

  it("あいまいモードのプリセットを選ぶと、折りたたんだままの記録方法と、与えた量の段階を反映する", () => {
    const preset: FeedingPresetWithItems = {
      id: "preset-1",
      householdId: "household-1",
      name: "おやつ",
      mode: "approximate",
      givenAmountRate: 10,
      leftoverRate: 20,
      items: [
        {
          id: "preset-item-1",
          foodProductId: "food-1",
          foodProductName: "ちゃおちゅーる",
          foodProductImageUrl: null,
          amountUnit: "g",
          givenAmountG: null,
          givenAmountLevel: "more",
          baseAmount: 50,
        },
      ],
    };
    const { container } = render(
      <FeedingRecordForm
        action={action}
        foodProducts={[createFoodProduct({})]}
        foodProductImageUrls={{}}
        recentlyUsedFoodProductIds={[]}
        presets={[preset]}
        submitLabel="記録する"
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: "おやつ" }));

    const trigger = screen.getByRole("button", { name: "記録方法" });
    expect(trigger).toHaveAttribute("aria-expanded", "false");
    expect(trigger).toHaveAccessibleDescription("あいまいモード");
    expect(
      container.querySelector<HTMLInputElement>('input[name="mode"]')?.value,
    ).toBe("approximate");
    const given = screen.getByRole("radiogroup", { name: "与えた量" });
    expect(within(given).getByRole("radio", { name: "多め" })).toBeChecked();
    // 基準量・増減率は閉じた「記録方法」の中に入り、推定した量を商品のカードに出す
    expect(submittedValues(container)).toEqual({
      "items.0.baseAmount": "50",
      givenAmountRate: "10",
      leftoverRate: "20",
    });
    expect(
      screen.getByText("推定: 与えた量 55g・残した量 0g"),
    ).toBeInTheDocument();
  });

  it("あいまいモードでは、記録方法の中で基準量と増減率を入力でき、推定した量が変わる", () => {
    render(
      <FeedingRecordForm
        action={action}
        foodProducts={[createFoodProduct({})]}
        foodProductImageUrls={{}}
        recentlyUsedFoodProductIds={[]}
        presets={[]}
        submitLabel="記録する"
      />,
    );
    openFeedingMode();
    expect(screen.queryByLabelText(/基準量/)).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("radio", { name: "あいまいモード" }));
    expect(screen.getByLabelText("与えた量の増減率（%）")).toHaveValue(5);
    expect(screen.getByLabelText("残した量の増減率（%）")).toHaveValue(5);
    expect(
      screen.getByText("「記録方法」で基準量を入力してください。"),
    ).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(/^基準量（g）/), {
      target: { value: "40" },
    });
    fireEvent.change(screen.getByLabelText("残した量の増減率（%）"), {
      target: { value: "10" },
    });
    fireEvent.click(screen.getByRole("radio", { name: "少なめ" }));
    fireEvent.click(screen.getByRole("radio", { name: "ほとんど残し" }));

    expect(
      screen.getByText("推定: 与えた量 38g・残した量 34.2g"),
    ).toBeInTheDocument();
  });

  it("商品が複数あれば、商品ごとの単位で基準量を入力する", () => {
    render(
      <FeedingRecordForm
        action={action}
        foodProducts={[
          createFoodProduct({}),
          createFoodProduct({ id: "food-2", name: "スープ", amountUnit: "ml" }),
        ]}
        foodProductImageUrls={{}}
        recentlyUsedFoodProductIds={["food-2"]}
        presets={[]}
        submitLabel="記録する"
      />,
    );
    openFeedingMode();
    fireEvent.click(screen.getByRole("radio", { name: "あいまいモード" }));
    fireEvent.click(screen.getByRole("button", { name: "商品を追加する" }));

    expect(screen.getByLabelText(/^スープの基準量（ml）/)).toHaveAttribute(
      "name",
      "items.0.baseAmount",
    );
    expect(
      screen.getByLabelText(/^ちゃおちゅーるの基準量（g）/),
    ).toHaveAttribute("name", "items.1.baseAmount");
  });

  it("閉じた記録方法の中の基準量が空のまま送ろうとすると、開いて見せる", () => {
    render(
      <FeedingRecordForm
        action={action}
        foodProducts={[createFoodProduct({})]}
        foodProductImageUrls={{}}
        recentlyUsedFoodProductIds={[]}
        presets={[]}
        submitLabel="記録する"
      />,
    );
    openFeedingMode();
    fireEvent.click(screen.getByRole("radio", { name: "あいまいモード" }));
    const baseAmount = screen.getByLabelText<HTMLInputElement>(/^基準量（g）/);
    openFeedingMode();
    const trigger = screen.getByRole("button", { name: "記録方法" });
    expect(trigger).toHaveAttribute("aria-expanded", "false");

    expect(baseAmount.form?.checkValidity()).toBe(false);

    expect(trigger).toHaveAttribute("aria-expanded", "true");
  });

  describe("プリセットを選んだとき", () => {
    const preset: FeedingPresetWithItems = {
      id: "preset-1",
      householdId: "household-1",
      name: "朝ごはん",
      mode: "strict",
      givenAmountRate: null,
      leftoverRate: null,
      items: ["food-1", "food-2"].map((foodProductId, index) => ({
        id: `preset-item-${index}`,
        foodProductId,
        foodProductName: foodProductId,
        foodProductImageUrl: null,
        amountUnit: "g",
        givenAmountG: 30 + index,
        givenAmountLevel: null,
        baseAmount: null,
      })),
    };

    function renderWithPreset() {
      render(
        <FeedingRecordForm
          action={action}
          foodProducts={[
            createFoodProduct({}),
            createFoodProduct({ id: "food-2", name: "カリカリ" }),
          ]}
          foodProductImageUrls={{}}
          recentlyUsedFoodProductIds={[]}
          presets={[preset]}
          submitLabel="記録する"
        />,
      );
    }

    it("入力したことを読み上げで伝える", () => {
      renderWithPreset();
      expect(screen.getByRole("status")).toBeEmptyDOMElement();

      fireEvent.click(screen.getByRole("button", { name: "朝ごはん" }));

      expect(screen.getByRole("status")).toHaveTextContent(
        "プリセット「朝ごはん」の内容を入力しました",
      );
    });

    it("プリセットから入力した商品だけを光らせ、あとから足した商品は光らせない", () => {
      renderWithPreset();
      expect(screen.getByRole("group", { name: "商品 1" })).not.toHaveAttribute(
        "data-from-preset",
      );

      fireEvent.click(screen.getByRole("button", { name: "朝ごはん" }));
      fireEvent.click(screen.getByRole("button", { name: "商品を追加する" }));

      const isFromPreset = (name: string) =>
        screen.getByRole("group", { name }).hasAttribute("data-from-preset");
      expect(["商品 1", "商品 2", "商品 3"].map(isFromPreset)).toEqual([
        true,
        true,
        false,
      ]);
    });
  });

  it("「商品を追加する」で足した商品だけを、広げながら出す", () => {
    const { container } = render(
      <FeedingRecordForm
        action={action}
        foodProducts={[createFoodProduct({})]}
        foodProductImageUrls={{}}
        recentlyUsedFoodProductIds={[]}
        presets={[]}
        submitLabel="記録する"
      />,
    );
    expect(container.querySelector("[data-added]")).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "商品を追加する" }));

    const added = container.querySelectorAll<HTMLElement>("[data-added]");
    expect(added).toHaveLength(1);
    expect(
      within(added[0]).getByRole("group", { name: "商品 2" }),
    ).toBeInTheDocument();
  });

  it("家の ID を渡すと、プリセットの「?」からヘルプを開ける", () => {
    const preset: FeedingPresetWithItems = {
      id: "preset-1",
      householdId: "household-1",
      name: "朝ごはん",
      mode: "strict",
      givenAmountRate: null,
      leftoverRate: null,
      items: [],
    };
    render(
      <FeedingRecordForm
        action={action}
        foodProducts={[createFoodProduct({})]}
        foodProductImageUrls={{}}
        recentlyUsedFoodProductIds={[]}
        presets={[preset]}
        presetHouseholdId="household-1"
        submitLabel="記録する"
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: "プリセットのヘルプ" }));

    expect(
      screen.getByRole("link", { name: "「プリセット」とは？" }),
    ).toHaveAttribute("href", "/help/feeding-presets?householdId=household-1");
    expect(
      screen.queryByText(/プリセットがありません/),
    ).not.toBeInTheDocument();
  });

  it("プリセットがなくても家の ID を渡すと、プリセットの欄に登録を勧める案内を表示する", () => {
    render(
      <FeedingRecordForm
        action={action}
        foodProducts={[createFoodProduct({})]}
        foodProductImageUrls={{}}
        recentlyUsedFoodProductIds={[]}
        presets={[]}
        presetHouseholdId="household-1"
        submitLabel="記録する"
      />,
    );

    expect(
      screen.getByRole("heading", { name: "プリセット" }),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        /プリセットがありません。登録すると複数の商品と与えた量を簡単に設定できます。/,
      ),
    ).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "登録はこちら" })).toHaveAttribute(
      "href",
      "/feeding-presets/new?householdId=household-1",
    );
    expect(
      screen.getByRole("button", { name: "プリセットのヘルプ" }),
    ).toBeInTheDocument();
  });

  it("家の ID を渡さずプリセットもないときは、プリセットの欄を表示しない", () => {
    render(
      <FeedingRecordForm
        action={action}
        foodProducts={[createFoodProduct({})]}
        foodProductImageUrls={{}}
        recentlyUsedFoodProductIds={[]}
        presets={[]}
        submitLabel="記録する"
      />,
    );

    expect(
      screen.queryByRole("heading", { name: "プリセット" }),
    ).not.toBeInTheDocument();
  });
});
