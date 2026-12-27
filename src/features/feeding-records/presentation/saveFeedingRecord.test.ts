import { describe, expect, it, vi } from "vitest";
import { GraphqlRequestError } from "@/features/graphql/presentation/client/request";
import { saveFeedingRecord } from "./saveFeedingRecord";

function recordForm(values: Record<string, string>): FormData {
  const data = new FormData();
  for (const [name, value] of Object.entries({
    occurredDate: "2026-10-08",
    occurredTime: "08:00",
    memo: "",
    "items.0.foodProductId": "food-1",
    ...values,
  })) {
    data.append(name, value);
  }
  return data;
}

const STRICT = {
  mode: "strict",
  "items.0.givenAmountG": "30.5",
  "items.0.leftoverAmountG": "0",
};

const APPROXIMATE = {
  mode: "approximate",
  givenAmountRate: "",
  leftoverRate: "20",
  "items.0.givenAmountLevel": "less",
  "items.0.leftoverLevel": "most",
  "items.0.baseAmount": "50",
};

describe("saveFeedingRecord", () => {
  it("厳格モードは量った量を送り、空の備考は null にする", async () => {
    const save = vi.fn(async () => {});

    const state = await saveFeedingRecord("cat-1", recordForm(STRICT), save);

    expect(save).toHaveBeenCalledExactlyOnceWith({
      occurredDate: "2026-10-08",
      occurredTime: "08:00",
      mode: "STRICT",
      memo: null,
      items: [
        { foodProductId: "food-1", givenAmountG: 30.5, leftoverAmountG: 0 },
      ],
    });
    expect(state).toEqual({ redirectTo: "/cats/cat-1/feeding-records" });
  });

  it("あいまいモードは段階・基準量・増減率を送り、空の増減率は既定値にする", async () => {
    const save = vi.fn(async () => {});

    await saveFeedingRecord(
      "cat-1",
      recordForm({ ...APPROXIMATE, memo: " 残して後で食べた " }),
      save,
    );

    expect(save).toHaveBeenCalledExactlyOnceWith({
      occurredDate: "2026-10-08",
      occurredTime: "08:00",
      mode: "APPROXIMATE",
      givenAmountRate: 5,
      leftoverRate: 20,
      memo: "残して後で食べた",
      items: [
        {
          foodProductId: "food-1",
          givenAmountLevel: "LESS",
          leftoverLevel: "MOST",
          baseAmount: 50,
        },
      ],
    });
  });

  it("足りない項目があれば送らず、サーバーと同じ名前の項目のエラーにする", async () => {
    const save = vi.fn(async () => {});

    expect(
      await saveFeedingRecord(
        "cat-1",
        recordForm({ ...APPROXIMATE, "items.0.baseAmount": "" }),
        save,
      ),
    ).toEqual({
      fieldErrors: { "items.0.baseAmount": ["基準量を入力してください"] },
    });
    expect(save).not.toHaveBeenCalled();
  });

  it("サーバーが断った商品のエラーを、商品の一覧のエラーにする", async () => {
    const fieldErrors = { items: ["選択された商品は保管庫にあります"] };

    expect(
      await saveFeedingRecord("cat-1", recordForm(STRICT), () =>
        Promise.reject(
          new GraphqlRequestError("断った", "BAD_USER_INPUT", fieldErrors),
        ),
      ),
    ).toEqual({ fieldErrors });
  });
});
