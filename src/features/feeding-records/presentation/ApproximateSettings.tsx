"use client";

import { FormField, FormRow } from "@/components/ui";
import type { FoodAmountUnit } from "@/db/schema/food-amount-units";
import {
  DEFAULT_APPROXIMATE_RATE,
  trimFloatError,
} from "../domain/approximateAmounts";
import styles from "./ApproximateSettings.module.css";
import { type ApproximateRateValues, parseRate } from "./approximateValues";

type ApproximateSettingsItem = {
  key: string;
  productName?: string;
  amountUnit: FoodAmountUnit;
  baseAmount: string;
  errorMessage?: string;
};

type ApproximateSettingsProps = {
  /** フォームの商品の行。並び順どおり */
  items: ApproximateSettingsItem[];
  onChangeBaseAmount: (index: number, baseAmount: string) => void;
  rates: ApproximateRateValues;
  onChangeRates: (rates: ApproximateRateValues) => void;
  rateErrors?: Partial<Record<keyof ApproximateRateValues, string[]>>;
  /** 与えた量の呼び方。プリセットでは「与える量」にする */
  givenAmountLabel?: string;
};

/**
 * あいまいモードの段階を量に直すための、商品ごとの基準量と増減率の入力欄。「記録方法」の中に置く。
 * 増減率は記録（プリセット）ごとに 1 組で、すべての商品に使う
 */
export function ApproximateSettings({
  items,
  onChangeBaseAmount,
  rates,
  onChangeRates,
  rateErrors,
  givenAmountLabel = "与えた量",
}: ApproximateSettingsProps) {
  const givenAmountRate = parseRate(rates, "givenAmountRate");
  const leftoverRate = parseRate(rates, "leftoverRate");

  return (
    <div className={styles.settings}>
      <p className={styles.lead}>
        「普通」にあたる量（基準量）から、食べた量とカロリーを推定します。
      </p>
      {items.map((item, index) => (
        <FormField
          key={item.key}
          name={`items.${index}.baseAmount`}
          // 商品が 1 つなら、どの商品の基準量かは明らかなため商品名を付けない
          label={
            items.length > 1
              ? `${item.productName ?? `商品 ${index + 1}`}の基準量（${item.amountUnit}）`
              : `基準量（${item.amountUnit}）`
          }
          type="number"
          inputMode="decimal"
          value={item.baseAmount}
          onChange={(value) => onChangeBaseAmount(index, value)}
          errorMessage={item.errorMessage}
          isRequired
        />
      ))}
      <FormRow>
        <FormField
          name="givenAmountRate"
          label={`${givenAmountLabel}の増減率（%）`}
          type="number"
          inputMode="decimal"
          placeholder={String(DEFAULT_APPROXIMATE_RATE)}
          value={rates.givenAmountRate}
          onChange={(value) =>
            onChangeRates({ ...rates, givenAmountRate: value })
          }
          description={
            givenAmountRate == null
              ? undefined
              : `「少なめ」は基準量の${trimFloatError(100 - givenAmountRate)}%、「多め」は${trimFloatError(100 + givenAmountRate)}%`
          }
          errorMessage={rateErrors?.givenAmountRate?.[0]}
        />
        <FormField
          name="leftoverRate"
          label="残した量の増減率（%）"
          type="number"
          inputMode="decimal"
          placeholder={String(DEFAULT_APPROXIMATE_RATE)}
          value={rates.leftoverRate}
          onChange={(value) => onChangeRates({ ...rates, leftoverRate: value })}
          description={
            leftoverRate == null
              ? undefined
              : `「少し残し」は${givenAmountLabel}の${leftoverRate}%、「ほとんど残し」は${trimFloatError(100 - leftoverRate)}%`
          }
          errorMessage={rateErrors?.leftoverRate?.[0]}
        />
      </FormRow>
    </div>
  );
}
