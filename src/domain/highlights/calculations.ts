import {
  addDays,
  addMonths,
  compareLocalDate,
  diffDays,
  getNaiveLocalDateParts,
  type LocalDate,
} from "@/domain/notifications/rules/localDate";

/*
 * ハイライトの、どの記録でも使う計算。日時はすべて naive UTC（日本時間の時計の数字を UTC として持つ値）で、
 * 「きょう」は `getNaiveLocalDateParts(getNaiveUtcNow())` で求める
 */

const MS_PER_DAY = 24 * 60 * 60 * 1000;
const MINUTES_PER_DAY = 24 * 60;

/** 日付の範囲。両端の日を含む */
export type Period = { from: LocalDate; to: LocalDate };

/**
 * `lastDay` で終わる `days` 日間。`periodsAgo` を渡すと、同じ長さの期間をその数だけさかのぼる。
 * 「この 7 日」は `recentPeriod(today, 7)`、「前の 7 日」は `recentPeriod(today, 7, 1)`
 */
export function recentPeriod(
  lastDay: LocalDate,
  days: number,
  periodsAgo = 0,
): Period {
  const to = addDays(lastDay, -days * periodsAgo);
  return { from: addDays(to, 1 - days), to };
}

/** 記録の日時が、期間の中の日か */
export function isInPeriod(at: Date, { from, to }: Period): boolean {
  const day = getNaiveLocalDateParts(at);
  return compareLocalDate(day, from) >= 0 && compareLocalDate(day, to) <= 0;
}

/** 期間の日を、古い順にすべて並べる */
export function daysInPeriod({ from, to }: Period): LocalDate[] {
  return Array.from({ length: diffDays(to, from) + 1 }, (_, index) =>
    addDays(from, index),
  );
}

/** `lastDay` の月までの `count` か月を、古い順に並べる。どれも、月のはじめの日 */
export function recentMonths(lastDay: LocalDate, count: number): LocalDate[] {
  const lastMonth = { ...lastDay, day: 1 };
  return Array.from({ length: count }, (_, index) =>
    addMonths(lastMonth, index + 1 - count),
  );
}

/** 「ふだんの間隔」に使う、直近の間隔の数。古い習慣に引っ張られないよう、すべての記録は使わない */
export const USUAL_INTERVAL_COUNT = 5;

/**
 * ふだんの間隔（ミリ秒）。直近の `count` 個の間隔の平均。`ats` は古い順に渡す。
 * 間隔が 1 つだけでは「ふだん」と言えないため、記録が 3 回に満たなければ null
 */
export function usualInterval(
  ats: readonly Date[],
  count = USUAL_INTERVAL_COUNT,
): number | null {
  const intervals = ats
    .slice(1)
    .map((at, index) => at.getTime() - ats[index].getTime())
    .slice(-count);
  if (intervals.length < 2) {
    return null;
  }
  return intervals.reduce((sum, interval) => sum + interval) / intervals.length;
}

/** ミリ秒を日数にする（四捨五入） */
export function toDays(ms: number): number {
  return Math.round(ms / MS_PER_DAY);
}

/** `base` からどれだけ増減したかの割合。25% 減なら -0.25。`base` が 0 なら、割合にできないため null */
export function differenceRatio(value: number, base: number): number | null {
  return base === 0 ? null : (value - base) / base;
}

/**
 * 合計に占める割合を、合わせて 100 になる整数の % にする。1 つずつ四捨五入すると 99% や 101% になることがあるため、
 * 切り捨ててから、端数の大きいものに残りを足す。合計が 0 なら、割合にできないため、どれも 0 にする
 */
export function toPercents(values: readonly number[]): number[] {
  const total = values.reduce((sum, value) => sum + value, 0);
  if (total === 0) {
    return values.map(() => 0);
  }
  const exact = values.map((value) => (value / total) * 100);
  const percents = exact.map(Math.floor);
  const rest = 100 - percents.reduce((sum, percent) => sum + percent, 0);
  const byFraction = exact
    .map((percent, index) => ({ index, fraction: percent - percents[index] }))
    .sort((a, b) => b.fraction - a.fraction);
  for (const { index } of byFraction.slice(0, rest)) {
    percents[index] += 1;
  }
  return percents;
}

/**
 * 値がいちばん大きいもの。同じ値のものがほかにもあれば、「いちばん」とは言えないため null。
 * 文と食い違わないよう、`toValue` では表示するのと同じ丸めた値を返す
 */
export function findSingleTop<Item>(
  items: readonly Item[],
  toValue: (item: Item) => number,
): Item | null {
  const max = Math.max(...items.map(toValue));
  const tops = items.filter((item) => toValue(item) === max);
  return tops.length === 1 ? tops[0] : null;
}

/** 記録の時刻がまとまっている時間帯 */
export type TimeCluster = {
  /** いちばん早い記録の時刻。0 時からの分数 */
  fromMinutes: number;
  /** いちばん遅い記録の時刻。日付をまたぐ時間帯では `fromMinutes` より小さい */
  toMinutes: number;
  /** この時間帯の記録が、すべての記録に占める割合（0〜1） */
  share: number;
};

/** 時間帯の長さの上限（分） */
const TIME_CLUSTER_MINUTES = 2 * 60;

/**
 * 記録の時刻が 2 時間以内にまとまっている時間帯を、記録の多い順に返す。
 * 朝と夜のように 2 つ以上あるときは、割合が `minShare` 以上のものをすべて返す
 */
export function findTimeClusters(
  ats: readonly Date[],
  minShare: number,
): TimeCluster[] {
  const clusters: TimeCluster[] = [];
  let rest = ats
    .map((at) => at.getUTCHours() * 60 + at.getUTCMinutes())
    .sort((a, b) => a - b);
  while (rest.length > 0) {
    const densest = densestWindow(rest);
    const share = densest.minutes.length / ats.length;
    if (share < minShare) {
      break;
    }
    clusters.push({
      fromMinutes: densest.from,
      toMinutes: (densest.from + densest.span) % MINUTES_PER_DAY,
      share,
    });
    rest = rest.filter((minutes) => !densest.minutes.includes(minutes));
  }
  return clusters;
}

/** いちばん多くの記録が入る時間帯。数が同じなら、短いほう・早いほうを選ぶ */
function densestWindow(minutes: readonly number[]) {
  return minutes
    .map((from) => {
      // 日付をまたぐ時間帯（23 時から 1 時など）も数えられるよう、`from` から何分後かで比べる
      const elapsedOf = (time: number) =>
        (time - from + MINUTES_PER_DAY) % MINUTES_PER_DAY;
      const inWindow = minutes.filter(
        (time) => elapsedOf(time) <= TIME_CLUSTER_MINUTES,
      );
      return {
        from,
        span: Math.max(...inWindow.map(elapsedOf)),
        minutes: inWindow,
      };
    })
    .reduce((best, window) => {
      const difference = window.minutes.length - best.minutes.length;
      return difference > 0 || (difference === 0 && window.span < best.span)
        ? window
        : best;
    });
}
