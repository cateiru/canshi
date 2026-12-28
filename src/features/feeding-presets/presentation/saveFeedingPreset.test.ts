import { describe, expect, it, vi } from "vitest";
import { GraphqlRequestError } from "@/features/graphql/presentation/client/request";
import { saveFeedingPreset } from "./saveFeedingPreset";

function presetForm(values: Record<string, string>): FormData {
  const data = new FormData();
  for (const [name, value] of Object.entries({ name: "朝ごはん", ...values })) {
    data.append(name, value);
  }
  return data;
}

const APPROXIMATE = {
  mode: "approximate",
  givenAmountRate: "",
  leftoverRate: "20",
  "items.0.foodProductId": "food-1",
  "items.0.givenAmountLevel": "less",
  "items.0.baseAmount": "50",
};

describe("saveFeedingPreset", () => {
  it("厳格モードは商品ごとの量を、並び順のまま送る", async () => {
    const save = vi.fn(async () => {});

    const state = await saveFeedingPreset(
      presetForm({
        mode: "strict",
        "items.0.foodProductId": "food-2",
        "items.0.givenAmountG": "30.5",
        "items.1.foodProductId": "food-1",
        "items.1.givenAmountG": "0",
      }),
      save,
    );

    expect(save).toHaveBeenCalledExactlyOnceWith({
      name: "朝ごはん",
      mode: "STRICT",
      items: [
        { foodProductId: "food-2", givenAmountG: 30.5 },
        { foodProductId: "food-1", givenAmountG: 0 },
      ],
    });
    expect(state).toEqual({ redirectTo: "/feeding-presets" });
  });

  it("あいまいモードは段階・基準量・増減率を送り、空の増減率は既定値にする", async () => {
    const save = vi.fn(async () => {});

    await saveFeedingPreset(presetForm(APPROXIMATE), save);

    expect(save).toHaveBeenCalledExactlyOnceWith({
      name: "朝ごはん",
      mode: "APPROXIMATE",
      givenAmountRate: 5,
      leftoverRate: 20,
      items: [
        { foodProductId: "food-1", givenAmountLevel: "LESS", baseAmount: 50 },
      ],
    });
  });

  it("足りない項目があれば送らず、サーバーと同じ名前の項目のエラーにする", async () => {
    const save = vi.fn(async () => {});

    expect(
      await saveFeedingPreset(
        presetForm({ ...APPROXIMATE, name: "", "items.0.baseAmount": "" }),
        save,
      ),
    ).toEqual({
      fieldErrors: {
        name: ["プリセット名を入力してください"],
        "items.0.baseAmount": ["基準量を入力してください"],
      },
    });
    expect(save).not.toHaveBeenCalled();
  });

  it("サーバーが断った商品のエラーを、商品の一覧のエラーにする", async () => {
    const fieldErrors = { items: ["選択された商品は保管庫にあります"] };

    expect(
      await saveFeedingPreset(presetForm(APPROXIMATE), () =>
        Promise.reject(
          new GraphqlRequestError("断った", "BAD_USER_INPUT", fieldErrors),
        ),
      ),
    ).toEqual({ fieldErrors });
  });
});
