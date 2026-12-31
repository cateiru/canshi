import {
  addDays,
  addMonths,
  compareLocalDate,
  diffDays,
  getNaiveLocalDateParts,
  isLeapYear,
  type LocalDate,
  localDateKey,
} from "@/domain/notifications/rules/localDate";
import type { HighlightChartDay } from "./charts";

/*
 * ハイライトの、どの記録でも使う計算。日時はすべて naive UTC（日本時間の時計の数字を UTC として持つ値）で、
 * 「きょう」は `getNaiveLocalDateParts(getNaiveUtcNow())` で求める
 */

const MS_PER_MINUTE = 60 * 1000;
const MINUTES_PER_DAY = 24 * 60;
const MS_PER_DAY = MINUTES_PER_DAY * MS_PER_MINUTE;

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

/** 期間の日を古い順にすべて並べ、記録（`ats`）のある日に印を付ける */
export function markDays(
  period: Period,
  ats: readonly Date[],
): HighlightChartDay[] {
  const recordedDays = new Set(
    ats.map((at) => localDateKey(getNaiveLocalDateParts(at))),
  );
  return daysInPeriod(period).map((day) => {
    const date = localDateKey(day);
    return { date, isMarked: recordedDays.has(date) };
  });
}

/** 記録のある日を、重複なしで並べる。`ats` を古い順に渡せば、古い順になる */
export function distinctDays(ats: readonly Date[]): LocalDate[] {
  const days = ats.map(getNaiveLocalDateParts);
  return [
    ...new Map(days.map((day) => [localDateKey(day), day] as const)).values(),
  ];
}

/** `lastDay` の月までの `count` か月を、古い順に並べる。どれも、月のはじめの日 */
export function recentMonths(lastDay: LocalDate, count: number): LocalDate[] {
  const lastMonth = { ...lastDay, day: 1 };
  return Array.from({ length: count }, (_, index) =>
    addMonths(lastMonth, index + 1 - count),
  );
}

/**
 * `years` 年後の同じ日。負の数なら、さかのぼる。うるう年でない年の 2 月 29 日は、誕生日と同じく 2 月 28 日にする
 */
export function addYears(day: LocalDate, years: number): LocalDate {
  const moved = { ...day, year: day.year + years };
  return moved.month === 2 && moved.day === 29 && !isLeapYear(moved.year)
    ? { ...moved, day: 28 }
    : moved;
}

/** `years` 年前の同じ日と、その前後 1 日 */
export function aroundYearsAgo(today: LocalDate, years: number): Period {
  const day = addYears(today, -years);
  return { from: addDays(day, -1), to: addDays(day, 1) };
}

export function isSameMonth(a: LocalDate, b: LocalDate): boolean {
  return a.year === b.year && a.month === b.month;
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

/**
 * いちばん新しいものから続いている、`isTarget` の値が同じもの。`items` は古い順に渡し、古い順に返す。
 * その前に続いていたものは、返した分を除いて、もう 1 度渡せば求められる
 */
export function latestRun<Item>(
  items: readonly Item[],
  isTarget: (item: Item) => boolean,
): readonly Item[] {
  const latest = items.at(-1);
  if (latest === undefined) {
    return [];
  }
  const isLatestTarget = isTarget(latest);
  return items.slice(
    items.findLastIndex((item) => isTarget(item) !== isLatestTarget) + 1,
  );
}

/** いちばん新しい日時 */
export function latestOf(dates: readonly Date[]): Date {
  return new Date(Math.max(...dates.map((date) => date.getTime())));
}

/** ミリ秒を日数にする（四捨五入） */
export function toDays(ms: number): number {
  return Math.round(ms / MS_PER_DAY);
}

/** `base` からどれだけ増減したかの割合。25% 減なら -0.25。`base` が 0 なら、割合にできないため null */
export function differenceRatio(value: number, base: number): number | null {
  return base === 0 ? null : (value - base) / base;
}

/** `base` から `ratio` 以上の割合で増えた・減ったか。`base` が 0 なら、割合にできないため false */
export function isChangedBy(
  ratio: number,
  value: number,
  base: number,
): boolean {
  return Math.abs(differenceRatio(value, base) ?? 0) >= ratio;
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
 * 朝と夜のように 2 つ以上あるときは、割合が `minShare` 以上のものをすべて返す。
 * `minDays` を渡すと、記録のある日がその数に満たない時間帯を除く（日付をまたぐ時間帯は、始まりの日の 1 日と数える）
 */
export function findTimeClusters(
  ats: readonly Date[],
  minShare: number,
  minDays = 1,
): TimeCluster[] {
  const clusters: TimeCluster[] = [];
  let rest = ats;
  while (rest.length > 0) {
    // 選んだ後に日数で除くと、重なっていて日数の足りる時間帯も一緒に失うため、選ぶときに見る
    const densest = bestWindow(rest, ({ records, dayCount }) => [
      Number(dayCount >= minDays),
      records.length,
    ]);
    const share = densest.records.length / ats.length;
    if (densest.dayCount < minDays || share < minShare) {
      break;
    }
    clusters.push({
      fromMinutes: densest.from,
      toMinutes: (densest.from + densest.span) % MINUTES_PER_DAY,
      share,
    });
    rest = rest.filter((at) => !densest.records.includes(at));
  }
  return clusters;
}

/** ふだんの時刻として伝える数の上限 */
const MAX_DAILY_TIMES = 4;
/** ふだんの時刻の時間帯に入っていてほしい、記録の割合 */
const MIN_DAILY_TIME_SHARE = 0.8;

/**
 * 毎日のように記録がある時刻（0 時からの分数）を、早い順に返す。「朝7時ごろと、夜7時ごろ」のように、1 日に
 * 何回かすることの、ふだんの時刻に使う。
 *
 * 記録のある日の半分より多くの日に記録がある、2 時間以内の時間帯を選び、その中央値を返す。半分より多い日に
 * 限るため、1 日に 1 回のことが広い時間に散らばっていても、2 つの時刻には分かれない。
 * どの時間帯にも入らない記録が多いときと、時間帯が多すぎるときは、時刻が決まっているとは言えないため空にする
 */
export function findDailyTimes(ats: readonly Date[]): number[] {
  const recordedDays = new Set(
    ats.map((at) => Math.floor(at.getTime() / MS_PER_DAY)),
  );
  const times: number[] = [];
  let rest = ats;
  while (rest.length > 0) {
    // 1 日に集中した記録に引っ張られないよう、記録の数より、記録のある日の数で選ぶ
    const window = bestWindow(rest, ({ dayCount, records }) => [
      dayCount,
      records.length,
    ]);
    if (window.dayCount <= recordedDays.size / 2) {
      break;
    }
    times.push(window.median);
    rest = rest.filter((at) => !window.records.includes(at));
  }
  const clusteredCount = ats.length - rest.length;
  return times.length <= MAX_DAILY_TIMES &&
    clusteredCount >= ats.length * MIN_DAILY_TIME_SHARE
    ? times.sort((a, b) => a - b)
    : [];
}

/** `from` から 2 時間以内の時間帯。日付をまたぐもの（23 時から 1 時など）もある */
type TimeWindow = {
  /** 始まりの時刻。0 時からの分数 */
  from: number;
  /** 始まりから、いちばん遅い記録までの分数 */
  span: number;
  /** 記録の時刻の中央値。0 時からの分数 */
  median: number;
  records: readonly Date[];
  /** 記録のある日の数。日付をまたぐ時間帯は、始まりの日の 1 日と数える */
  dayCount: number;
};

/**
 * 記録の時刻から始まる時間帯のうち、`scoresOf` の値がいちばん大きいもの。値は前から順に比べる。
 * どれも同じなら、短いほう・早いほうを選ぶ
 */
function bestWindow(
  ats: readonly Date[],
  scoresOf: (window: TimeWindow) => number[],
): TimeWindow {
  const isBetter = (window: TimeWindow, best: TimeWindow) => {
    const bestScores = [...scoresOf(best), -best.span];
    const difference = [...scoresOf(window), -window.span]
      .map((score, index) => score - bestScores[index])
      .find((value) => value !== 0);
    return difference !== undefined && difference > 0;
  };
  return [...new Set(ats.map(toMinutes).map((at) => at % MINUTES_PER_DAY))]
    .sort((a, b) => a - b)
    .map((from) => windowFrom(from, ats))
    .reduce((best, window) => (isBetter(window, best) ? window : best));
}

function windowFrom(from: number, ats: readonly Date[]): TimeWindow {
  const records = ats
    .map((at) => {
      const minutes = toMinutes(at) - from;
      const day = Math.floor(minutes / MINUTES_PER_DAY);
      return { at, day, elapsed: minutes - day * MINUTES_PER_DAY };
    })
    .filter(({ elapsed }) => elapsed <= TIME_CLUSTER_MINUTES)
    .sort((a, b) => a.elapsed - b.elapsed);
  return {
    from,
    span: records[records.length - 1].elapsed,
    median:
      (from + records[Math.floor(records.length / 2)].elapsed) %
      MINUTES_PER_DAY,
    records: records.map(({ at }) => at),
    dayCount: new Set(records.map(({ day }) => day)).size,
  };
}

/** 1970 年からの分数。1 日の分数で割った余りが、時刻になる */
function toMinutes(at: Date): number {
  return Math.floor(at.getTime() / MS_PER_MINUTE);
}
