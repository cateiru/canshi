import { describe, expect, it, vi } from "vitest";
import { saveWaterRecord } from "./saveWaterRecord";

function formData(values: Record<string, string>) {
  const data = new FormData();
  for (const [name, value] of Object.entries({
    occurredDate: "2026-12-24",
    occurredTime: "08:00",
    measurementMethod: "scale",
    suppliedAmountMl: "120",
    remainingAmountMl: "",
    subjectiveAmount: "",
    memo: "",
    ...values,
  })) {
    data.set(name, value);
  }
  return data;
}

describe("saveWaterRecord", () => {
  it("空にした項目を、編集で消えるよう null で送る", async () => {
    const save = vi.fn(async () => {});

    const state = await saveWaterRecord(
      "cat-1",
      formData({ hasSpill: "on" }),
      save,
    );

    expect(save).toHaveBeenCalledWith({
      occurredDate: "2026-12-24",
      occurredTime: "08:00",
      measurementMethod: "SCALE",
      suppliedAmountMl: 120,
      remainingAmountMl: null,
      hasSpill: true,
      wasWaterChanged: false,
      subjectiveAmount: null,
      memo: null,
    });
    expect(state).toEqual({ redirectTo: "/cats/cat-1/water-records" });
  });

  it("選んだ値を、GraphQL の enum の値で送る", async () => {
    const save = vi.fn(async () => {});

    await saveWaterRecord(
      "cat-1",
      formData({
        measurementMethod: "measuring_cup",
        subjectiveAmount: "less",
      }),
      save,
    );

    expect(save).toHaveBeenCalledWith(
      expect.objectContaining({
        measurementMethod: "MEASURING_CUP",
        subjectiveAmount: "LESS",
      }),
    );
  });

  it("正しくない値は送らず、項目ごとのエラーを返す", async () => {
    const save = vi.fn(async () => {});

    const state = await saveWaterRecord(
      "cat-1",
      formData({ suppliedAmountMl: "", remainingAmountMl: "abc" }),
      save,
    );

    expect(save).not.toHaveBeenCalled();
    expect(state.fieldErrors).toEqual({
      suppliedAmountMl: ["給水量は0より大きい値を入力してください"],
      remainingAmountMl: ["残量は数値で入力してください"],
    });
  });
});
