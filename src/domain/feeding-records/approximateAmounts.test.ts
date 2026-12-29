import { describe, expect, it } from "vitest";
import {
  estimateApproximateIntake,
  estimateGivenAmount,
  estimateLeftoverAmount,
  leftoverAmountOf,
  roundEstimatedAmount,
} from "./approximateAmounts";

const rates = { givenAmountRate: 5, leftoverRate: 5 };

describe("estimateGivenAmount", () => {
  it("「少なめ」「多め」は、基準量から増減率だけ増減する", () => {
    expect(estimateGivenAmount(50, "less", rates)).toBe(47.5);
    expect(estimateGivenAmount(50, "normal", rates)).toBe(50);
    expect(estimateGivenAmount(50, "more", rates)).toBe(52.5);
  });
});

describe("estimateLeftoverAmount", () => {
  it("「少し残し」は増減率だけ残し、「ほとんど残し」は増減率だけ食べたとみなす", () => {
    expect(estimateLeftoverAmount(50, "none", rates)).toBe(0);
    expect(estimateLeftoverAmount(50, "little", rates)).toBe(2.5);
    expect(estimateLeftoverAmount(50, "most", rates)).toBe(47.5);
  });
});

describe("estimateApproximateIntake", () => {
  it("残した量は、推定した与えた量に対する割合で計算する", () => {
    expect(
      estimateApproximateIntake(
        50,
        { givenAmountLevel: "more", leftoverLevel: "little" },
        { givenAmountRate: 20, leftoverRate: 10 },
      ),
    ).toBe(54);
  });
});

describe("leftoverAmountOf", () => {
  const approximate = {
    leftoverAmountG: null,
    baseAmount: 50,
    givenAmountLevel: "more",
    leftoverLevel: "little",
    givenAmountRate: 20,
    leftoverRate: 10,
  } as const;

  it("厳格モードでは、量った値をそのまま返す", () => {
    expect(
      leftoverAmountOf({
        leftoverAmountG: 3,
        baseAmount: null,
        givenAmountLevel: null,
        leftoverLevel: null,
        givenAmountRate: null,
        leftoverRate: null,
      }),
    ).toBe(3);
  });

  it("あいまいモードでは、推定した与えた量に対する割合で推定する", () => {
    expect(leftoverAmountOf(approximate)).toBe(6);
    expect(leftoverAmountOf({ ...approximate, leftoverLevel: "none" })).toBe(0);
  });

  it("基準量のない記録では、わからない", () => {
    expect(leftoverAmountOf({ ...approximate, baseAmount: null })).toBe(null);
  });
});

describe("roundEstimatedAmount", () => {
  it("小数第二位を四捨五入する", () => {
    expect(roundEstimatedAmount(49.875)).toBe(49.9);
    expect(roundEstimatedAmount(1.05)).toBe(1.1);
    expect(roundEstimatedAmount(50)).toBe(50);
  });
});
