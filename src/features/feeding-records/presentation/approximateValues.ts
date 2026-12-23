import {
  type ApproximateRates,
  DEFAULT_APPROXIMATE_RATE,
  MAX_GIVEN_AMOUNT_RATE,
  MAX_LEFTOVER_RATE,
} from "../domain/approximateAmounts";

/** フォームで入力中の増減率（%） */
export type ApproximateRateValues = Record<keyof ApproximateRates, string>;

/** 保存済みの増減率をフォームの値にする。厳格モードなどで持っていなければ既定値にする */
export function toRateValues(
  source:
    | { givenAmountRate: number | null; leftoverRate: number | null }
    | undefined,
): ApproximateRateValues {
  return {
    givenAmountRate: String(
      source?.givenAmountRate ?? DEFAULT_APPROXIMATE_RATE,
    ),
    leftoverRate: String(source?.leftoverRate ?? DEFAULT_APPROXIMATE_RATE),
  };
}

const MAX_RATE: Record<keyof ApproximateRates, number> = {
  givenAmountRate: MAX_GIVEN_AMOUNT_RATE,
  leftoverRate: MAX_LEFTOVER_RATE,
};

/** 入力中の増減率を数値にする。空なら保存するときと同じく既定値、範囲の外なら null */
export function parseRate(
  rates: ApproximateRateValues,
  key: keyof ApproximateRates,
): number | null {
  const value = rates[key].trim();
  const rate = value === "" ? DEFAULT_APPROXIMATE_RATE : Number(value);
  return rate >= 0 && rate <= MAX_RATE[key] ? rate : null;
}

/** 入力中の基準量を数値にする。空・0 以下なら null */
export function parseBaseAmount(value: string): number | null {
  const baseAmount = Number(value);
  return baseAmount > 0 && Number.isFinite(baseAmount) ? baseAmount : null;
}

/** 「記録方法」の中の入力欄（基準量・増減率）に、入力エラーがあるか */
export function hasApproximateSettingsError(
  fieldErrors:
    | (Partial<Record<keyof ApproximateRates, string[]>> & {
        itemErrors?: { baseAmount?: string[] }[];
      })
    | undefined,
): boolean {
  return (
    fieldErrors?.givenAmountRate != null ||
    fieldErrors?.leftoverRate != null ||
    // エラーのない商品は歯抜け（undefined）になる
    (fieldErrors?.itemErrors?.some((errors) => errors?.baseAmount != null) ??
      false)
  );
}
