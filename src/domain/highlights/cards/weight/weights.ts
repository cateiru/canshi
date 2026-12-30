import { calculateAge } from "@/domain/cats/age";
import {
  addMonths,
  compareLocalDate,
  diffDays,
  getNaiveLocalDateParts,
  type LocalDate,
  localDateKey,
  localDateToUtcMidnight,
} from "@/domain/notifications/rules/localDate";
import { isInPeriod, type Period } from "../../calculations";
import type { HighlightLineChart } from "../../charts";
import type { HighlightWeightRecord } from "../../sources";

/*
 * 体重のカードで共通に使う、記録の整え方・比べる記録の選び方と、折れ線
 */

/** 1 回の測定 */
export type Weight = {
  at: Date;
  day: LocalDate;
  /** 一覧の表示と同じ 0.01kg に丸め、計算の誤差が出ないよう g の整数で持つ */
  grams: number;
};

export type WeightInput = {
  /** すべての測定。古い順 */
  weights: readonly Weight[];
  /** 日ごとの、最後の測定。古い順。同じ日の量り直しは 1 回とみなす */
  days: readonly Weight[];
  latest: Weight;
};

/** 記録がなければ null */
export function toWeightInput(
  records: readonly HighlightWeightRecord[],
): WeightInput | null {
  const weights = records
    .map(({ occurredAt, catWeightKg }) => ({
      at: occurredAt,
      day: getNaiveLocalDateParts(occurredAt),
      grams: Math.round(Number(catWeightKg.toFixed(2)) * 100) * 10,
    }))
    // 0.00kg になる記録とは、割合を比べられない
    .filter(({ grams }) => grams > 0);
  const days = lastOfEachDay(weights);
  const latest = days.at(-1);
  return latest ? { weights, days, latest } : null;
}

/** 日ごとの、最後のもの。`items` は古い順に渡す */
export function lastOfEachDay<Item extends { day: LocalDate }>(
  items: readonly Item[],
): Item[] {
  return [
    ...new Map(
      items.map((item) => [localDateKey(item.day), item] as const),
    ).values(),
  ];
}

/** 「いま」の体重とみなす、最後の測定からの月数。「2ヶ月以内に2回以上の記録」に合わせる */
const RECENT_MONTHS = 2;

/** 最近の測定か。測るのをやめた猫に、昔の体重を今のことのように伝えないために使う */
export function isRecent({ day }: { day: LocalDate }, today: LocalDate) {
  return compareLocalDate(day, addMonths(today, -RECENT_MONTHS)) >= 0;
}

/**
 * 期間の中で、`target` にいちばん近い日のもの。「1 年前」のちょうどその日には、記録がないことが多いため。
 * `items` は古い順に渡し、同じ近さなら古いほうを選ぶ
 */
export function findClosest<Item extends { at: Date; day: LocalDate }>(
  items: readonly Item[],
  target: LocalDate,
  period: Period,
): Item | null {
  const distanceOf = ({ day }: Item) => Math.abs(diffDays(day, target));
  return items
    .filter(({ at }) => isInPeriod(at, period))
    .reduce<Item | null>(
      (closest, item) =>
        closest === null || distanceOf(item) < distanceOf(closest)
          ? item
          : closest,
      null,
    );
}

const DAYS_PER_MONTH = 365.25 / 12;

/** 期間の長さを、四捨五入した月の数で表す。6 か月より長くても「半年」にする */
export function describeMonths(from: LocalDate, to: LocalDate): string {
  const months = Math.round(diffDays(to, from) / DAYS_PER_MONTH);
  return months >= 6 ? "半年" : `${months}ヶ月`;
}

/** その日に、まだ 1 歳になっていないか。生年月日がなければ、子ねことはみなさない */
export function isUnderOneYear(
  birthDate: string | null,
  day: LocalDate,
): boolean {
  return (
    birthDate !== null &&
    calculateAge(birthDate, localDateToUtcMidnight(day)).years < 1
  );
}

/** 体重の折れ線。両端の名前は、付けないときに null を渡す。`band` は背景に付ける幅（kg） */
export function weightLineChart(
  days: readonly Weight[],
  startLabel: string | null,
  endLabel: string | null,
  band: HighlightLineChart["lines"][number]["band"] = null,
): HighlightLineChart {
  return {
    type: "line",
    lines: [
      {
        title: null,
        points: days.map(({ day, grams }) => ({
          date: localDateKey(day),
          value: grams / 1000,
          // 点の上に置くため、単位は付けない（文に単位がある）
          valueText: (grams / 1000).toFixed(2),
        })),
        startLabel,
        endLabel,
        band,
      },
    ],
  };
}
