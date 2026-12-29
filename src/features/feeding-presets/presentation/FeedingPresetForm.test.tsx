import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { FoodProductOption } from "@/features/food-products/presentation/foodProductView";
import type { GraphqlFormState } from "@/features/graphql/presentation/client/useGraphqlMutation";
import { FeedingPresetForm } from "./FeedingPresetForm";

// useSubmitActionState が使うルーターのフックをテスト用に差し替える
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

/** 商品と量の違う 3 件のプリセットを編集する */
function renderReorderForm(state: GraphqlFormState = {}) {
  const names = ["カリカリ", "ウェット", "おやつ"];
  const action = vi.fn(
    async (_state: GraphqlFormState, _formData: FormData) => state,
  );
  render(
    <FeedingPresetForm
      action={action}
      households={[
        {
          id: "household-1",
          name: "うち",
          foodProducts: names.map((name, index) => ({
            ...foodProduct,
            id: `food-${index + 1}`,
            name,
          })),
        },
      ]}
      preset={{
        id: "preset-1",
        name: "朝ごはん",
        mode: "strict",
        givenAmountRate: null,
        leftoverRate: null,
        items: names.map((name, index) => ({
          key: `item-${index + 1}`,
          foodProductId: `food-${index + 1}`,
          foodProductName: name,
          givenAmountG: (index + 1) * 10,
          givenAmountLevel: null,
          baseAmount: null,
          amountUnit: "g",
          thumbnailUrl: undefined,
        })),
      }}
      submitLabel="保存する"
    />,
  );
  return action;
}

const button = (name: string) => screen.getByRole("button", { name });
const amounts = () =>
  screen
    .getAllByLabelText("与える量（g）")
    .map((input) => (input as HTMLInputElement).value);
const submit = () =>
  fireEvent.submit(button("保存する").closest("form") as Element);

// つかんで動かすところは、jsdom には要素の位置がないため、E2E（e2e/app/feeding-presets.spec.ts）で確かめる
describe("商品の並べ替え", () => {
  beforeEach(() => {
    // jsdom にないため、動きのないものとして扱う
    document.getAnimations = () => [];
    Element.prototype.getAnimations = () => [];
  });

  it("上下のボタンで 1 つずつ動かし、動かした順番で保存する", async () => {
    const action = renderReorderForm();
    fireEvent.click(button("「おやつ」を上へ"));
    expect(amounts()).toEqual(["10", "30", "20"]);
    expect(
      screen.getByText("「おやつ」を2番目に動かしました"),
    ).toBeInTheDocument();
    fireEvent.click(button("「カリカリ」を下へ"));
    expect(amounts()).toEqual(["30", "10", "20"]);

    submit();
    await waitFor(() => expect(action).toHaveBeenCalledOnce());
    const formData = action.mock.calls[0][1];
    expect(
      [0, 1, 2].map((index) => [
        formData.get(`items.${index}.foodProductId`),
        formData.get(`items.${index}.givenAmountG`),
      ]),
    ).toEqual([
      ["food-3", "30"],
      ["food-1", "10"],
      ["food-2", "20"],
    ]);
  });

  it("dnd-kit の写しの入力欄が残っているうちに保存しても、画面の順番で送る", async () => {
    const action = renderReorderForm();
    const first = screen.getByRole("group", { name: "商品 1" });
    first.insertAdjacentElement(
      "beforebegin",
      first.cloneNode(true) as Element,
    );
    fireEvent.click(button("「おやつ」を上へ"));

    submit();
    await waitFor(() => expect(action).toHaveBeenCalledOnce());
    const formData = action.mock.calls[0][1];
    expect(
      [0, 1, 2].map((index) => formData.getAll(`items.${index}.givenAmountG`)),
    ).toEqual([["10"], ["30"], ["20"]]);
  });

  it("続けて押せるよう、押したボタンにフォーカスを残す。端では反対向きのボタンに移す", () => {
    renderReorderForm();
    fireEvent.click(button("「おやつ」を上へ"));
    expect(button("「おやつ」を上へ")).toHaveFocus();
    fireEvent.click(button("「おやつ」を上へ"));
    expect(button("「おやつ」を上へ")).toBeDisabled();
    expect(button("「おやつ」を下へ")).toHaveFocus();
  });

  it("商品ごとのエラーは、並べ替えた後も同じ商品に出す", async () => {
    renderReorderForm({
      fieldErrors: { "items.2.givenAmountG": ["与える量が大きすぎます"] },
    });
    submit();
    await screen.findByText("与える量が大きすぎます");
    fireEvent.click(button("「おやつ」を上へ"));

    expect(
      within(screen.getByRole("group", { name: "商品 2" })).getByText(
        "与える量が大きすぎます",
      ),
    ).toBeVisible();
  });

  it("商品が 1 つなら、並べ替える操作を出さない", () => {
    renderForm();
    expect(
      screen.queryByRole("button", { name: "「カリカリ」を並べ替える" }),
    ).toBeNull();

    fireEvent.click(button("商品を追加する"));
    expect(
      screen.getAllByRole("button", { name: "「カリカリ」を並べ替える" }),
    ).toHaveLength(2);
  });
});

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
