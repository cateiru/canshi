import { toPercents } from "../../calculations";
import type { HighlightShareChart } from "../../charts";
import { formatTenths } from "../../labels";

/** カロリーの内訳の 1 つ */
export type CalorieShare<Key> = {
  key: Key;
  kcal: number;
  /** すべてに占める割合（%）。1 以上の整数で、合わせて 100 になる */
  percent: number;
};

/**
 * カロリーの内訳を、大きい順に並べる。0% になるものは除く。残りが 2 つに満たなければ、分けて伝えることが
 * ないため null
 */
export function toCalorieShares<Key>(
  parts: readonly { key: Key; kcal: number }[],
): CalorieShare<Key>[] | null {
  const kcalByKey = new Map<Key, number>();
  for (const { key, kcal } of parts) {
    kcalByKey.set(key, (kcalByKey.get(key) ?? 0) + kcal);
  }
  const percents = toPercents([...kcalByKey.values()]);
  const shares = [...kcalByKey]
    .map(([key, kcal], index) => ({ key, kcal, percent: percents[index] }))
    .filter(({ percent }) => percent > 0)
    .sort((a, b) => b.kcal - a.kcal);
  return shares.length < 2 ? null : shares;
}

/** 「カロリーの9割が、ドライフードです。」 */
export function describeCalorieShare(percent: number, name: string): string {
  return `カロリーの${formatTenths(percent)}が、${name}です。`;
}

/** 内訳を渡した順に 1 本に並べた、割合の帯。`top` を強調する */
export function calorieShareChart<Key>(
  shares: readonly CalorieShare<Key>[],
  top: CalorieShare<Key>,
  labelOf: (key: Key) => string,
): HighlightShareChart {
  return {
    type: "share",
    segments: shares.map((share) => ({
      label: labelOf(share.key),
      value: share.kcal,
      valueText: `${share.percent}%`,
      isEmphasized: share === top,
    })),
  };
}
