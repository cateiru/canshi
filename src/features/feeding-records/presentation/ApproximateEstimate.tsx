import type {
  GivenAmountLevel,
  LeftoverLevel,
} from "@/db/schema/feeding-modes";
import type { FoodAmountUnit } from "@/db/schema/food-amount-units";
import {
  estimateGivenAmount,
  estimateLeftoverAmount,
  roundEstimatedAmount,
} from "@/domain/feeding-records/approximateAmounts";
import styles from "./ApproximateEstimate.module.css";
import {
  type ApproximateRateValues,
  parseBaseAmount,
  parseRate,
} from "./approximateValues";

type ApproximateEstimateProps = {
  baseAmount: string;
  amountUnit: FoodAmountUnit;
  rates: ApproximateRateValues;
  givenAmountLevel: GivenAmountLevel;
  /** 残した量の段階。プリセットは残した量を持たないため渡さない */
  leftoverLevel?: LeftoverLevel;
};

/**
 * あいまいモードで選んだ段階が、どれだけの量になるかを商品ごとに添える。
 * 基準量・増減率は折りたたんだ「記録方法」の中にあるため、閉じたままでも量がわかるようにする
 */
export function ApproximateEstimate({
  baseAmount,
  amountUnit,
  rates,
  givenAmountLevel,
  leftoverLevel,
}: ApproximateEstimateProps) {
  const base = parseBaseAmount(baseAmount);
  if (base == null) {
    return (
      <p className={styles.estimate}>
        「記録方法」で基準量を入力してください。
      </p>
    );
  }
  const givenAmountRate = parseRate(rates, "givenAmountRate");
  const leftoverRate = parseRate(rates, "leftoverRate");
  if (givenAmountRate == null || leftoverRate == null) {
    return null;
  }

  const given = estimateGivenAmount(base, givenAmountLevel, {
    givenAmountRate,
  });
  const format = (amount: number) =>
    `${roundEstimatedAmount(amount)}${amountUnit}`;
  return (
    <p className={styles.estimate}>
      {leftoverLevel == null
        ? `推定: 与える量 ${format(given)}`
        : `推定: 与えた量 ${format(given)}・残した量 ${format(
            estimateLeftoverAmount(given, leftoverLevel, { leftoverRate }),
          )}`}
    </p>
  );
}
