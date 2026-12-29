import type {
  GivenAmountLevel,
  LeftoverLevel,
} from "@/db/schema/feeding-modes";
import { calculateEstimatedIntakeG } from "./calculations";

/**
 * あいまいモードの増減率（値オブジェクト。%）。記録・プリセットごとに持ち、すべての商品に使う
 */
export type ApproximateRates = {
  /** 与えた量の「少なめ」「多め」が、「普通」（基準量）から増減する割合 */
  readonly givenAmountRate: number;
  /** 残した量の「少し残し」で残す割合。「ほとんど残し」では、逆にこの割合だけ食べたとみなす */
  readonly leftoverRate: number;
};

/** 指定しないときの増減率（%） */
export const DEFAULT_APPROXIMATE_RATE = 5;

/** 与えた量の増減率の上限（%）。超えると「少なめ」が 0 を下回る */
export const MAX_GIVEN_AMOUNT_RATE = 100;

/** 残した量の増減率の上限（%）。超えると「少し残し」が「ほとんど残し」より多くなる */
export const MAX_LEFTOVER_RATE = 50;

/** 計算で乗った二進数の誤差（49.999…など）を除く */
export function trimFloatError(value: number): number {
  return Number(value.toPrecision(12));
}

/** 段階の与えた量を、基準量（商品の単位。g か ml）と増減率から推定する */
export function estimateGivenAmount(
  baseAmount: number,
  level: GivenAmountLevel,
  { givenAmountRate }: Pick<ApproximateRates, "givenAmountRate">,
): number {
  const percent = {
    less: 100 - givenAmountRate,
    normal: 100,
    more: 100 + givenAmountRate,
  }[level];
  return trimFloatError((baseAmount * percent) / 100);
}

/** 段階の残した量を、推定した与えた量に対する割合で推定する */
export function estimateLeftoverAmount(
  givenAmount: number,
  level: LeftoverLevel,
  { leftoverRate }: Pick<ApproximateRates, "leftoverRate">,
): number {
  const percent = {
    none: 0,
    little: leftoverRate,
    most: 100 - leftoverRate,
  }[level];
  return trimFloatError((givenAmount * percent) / 100);
}

/** 段階の与えた量・残した量から、摂取量を推定する */
export function estimateApproximateIntake(
  baseAmount: number,
  levels: { givenAmountLevel: GivenAmountLevel; leftoverLevel: LeftoverLevel },
  rates: ApproximateRates,
): number {
  const given = estimateGivenAmount(baseAmount, levels.givenAmountLevel, rates);
  const leftover = estimateLeftoverAmount(given, levels.leftoverLevel, rates);
  return trimFloatError(calculateEstimatedIntakeG(given, leftover));
}

/** 残した量を求めるのに使う、記録と明細の項目。厳格モードの記録では、量のほかは null */
type LeftoverAmounts = {
  leftoverAmountG: number | null;
  baseAmount: number | null;
  givenAmountLevel: GivenAmountLevel | null;
  leftoverLevel: LeftoverLevel | null;
  givenAmountRate: number | null;
  leftoverRate: number | null;
};

/**
 * 明細の残した量（商品の単位）。厳格モードでは量った値、あいまいモードでは基準量・増減率と段階からの推定。
 * 推定した量は保存していないため、読んでから求める。基準量のない記録では null
 */
export function leftoverAmountOf({
  leftoverAmountG,
  baseAmount,
  givenAmountLevel,
  leftoverLevel,
  givenAmountRate,
  leftoverRate,
}: LeftoverAmounts): number | null {
  if (
    baseAmount === null ||
    givenAmountLevel === null ||
    leftoverLevel === null ||
    givenAmountRate === null ||
    leftoverRate === null
  ) {
    return leftoverAmountG;
  }
  const given = estimateGivenAmount(baseAmount, givenAmountLevel, {
    givenAmountRate,
  });
  return estimateLeftoverAmount(given, leftoverLevel, { leftoverRate });
}

/** 推定した量を小数第一位までに四捨五入する。段階から求めた量に、それより細かい桁は意味がないため */
export function roundEstimatedAmount(value: number): number {
  return Math.round(trimFloatError(value * 10)) / 10;
}
