import { describe, expect, it } from "vitest";
import {
  localDateKey,
  parseDateOnly,
} from "@/domain/notifications/rules/localDate";
import {
  daysInPeriod,
  differenceRatio,
  findSingleTop,
  findTimeClusters,
  isInPeriod,
  recentMonths,
  recentPeriod,
  toDays,
  toPercents,
  usualInterval,
} from "./calculations";

const today = parseDateOnly("2026-12-22");
const at = (dateTime: string) => new Date(`${dateTime}:00Z`);

describe("期間の区切り", () => {
  const keysOf = ({ from, to }: ReturnType<typeof recentPeriod>) => [
    localDateKey(from),
    localDateKey(to),
  ];

  it("この 7 日は、きょうを含む 7 日間。前の 7 日は、その前の日までの 7 日間", () => {
    expect(keysOf(recentPeriod(today, 7))).toEqual([
      "2026-12-16",
      "2026-12-22",
    ]);
    expect(keysOf(recentPeriod(today, 7, 1))).toEqual([
      "2026-12-09",
      "2026-12-15",
    ]);
    expect(keysOf(recentPeriod(today, 30))).toEqual([
      "2026-11-23",
      "2026-12-22",
    ]);
  });

  it("両端の日の、0 時から 23:59 までの記録を含む", () => {
    const period = recentPeriod(today, 7);

    expect(
      [
        "2026-12-15T23:59",
        "2026-12-16T00:00",
        "2026-12-22T23:59",
        "2026-12-23T00:00",
      ].map((dateTime) => isInPeriod(at(dateTime), period)),
    ).toEqual([false, true, true, false]);
  });

  it("月をまたぐ期間の日を、古い順に並べる", () => {
    expect(
      daysInPeriod(recentPeriod(parseDateOnly("2026-12-02"), 4)).map(
        localDateKey,
      ),
    ).toEqual(["2026-11-29", "2026-11-30", "2026-12-01", "2026-12-02"]);
  });
});

it("recentMonths は、年と、日の数の違う月をまたいで、月のはじめを古い順に並べる", () => {
  expect(
    recentMonths(parseDateOnly("2027-03-31"), 5).map(localDateKey),
  ).toEqual([
    "2026-11-01",
    "2026-12-01",
    "2027-01-01",
    "2027-02-01",
    "2027-03-01",
  ]);
});

describe("usualInterval", () => {
  const daysOf = (...dates: string[]) => {
    const interval = usualInterval(dates.map((date) => at(`${date}T00:00`)));
    return interval === null ? null : toDays(interval);
  };

  it("隣り合う記録の間隔を平均する", () => {
    // 73 日・67 日
    expect(daysOf("2026-06-21", "2026-09-02", "2026-11-08")).toBe(70);
  });

  it("記録が 3 回に満たなければ求めない", () => {
    expect(daysOf()).toBe(null);
    expect(daysOf("2026-09-02")).toBe(null);
    expect(daysOf("2026-09-02", "2026-11-08")).toBe(null);
  });

  it("直近の 5 つの間隔だけを使う", () => {
    // はじめの 100 日あいた間隔は、6 つ前のため使わない
    expect(
      daysOf(
        "2026-08-01",
        "2026-11-09",
        "2026-11-19",
        "2026-11-29",
        "2026-12-09",
        "2026-12-19",
        "2026-12-29",
      ),
    ).toBe(10);
  });
});

it("differenceRatio は、比べるもとが 0 なら割合を求めない", () => {
  expect(differenceRatio(150, 200)).toBe(-0.25);
  expect(differenceRatio(3, 2)).toBe(0.5);
  expect(differenceRatio(3, 0)).toBe(null);
});

describe("toPercents", () => {
  it("四捨五入では 100% にならないときも、合わせて 100% にする", () => {
    expect(toPercents([198, 16, 6])).toEqual([90, 7, 3]);
    // 四捨五入だと、99%（33 が 3 つ）と 101%（13 と 88）になる
    expect(toPercents([1, 1, 1])).toEqual([34, 33, 33]);
    expect(toPercents([1, 7])).toEqual([13, 87]);
  });

  it("1 つだけなら 100%、合計が 0 なら 0% にする", () => {
    expect(toPercents([5])).toEqual([100]);
    expect(toPercents([0, 0])).toEqual([0, 0]);
    expect(toPercents([])).toEqual([]);
  });
});

it("findSingleTop は、いちばん大きいものが 2 つ以上あれば選ばない", () => {
  const topOf = (...values: number[]) =>
    findSingleTop(values, (value) => Math.round(value));

  expect(topOf(1, 3, 2)).toBe(3);
  expect(topOf(3.4, 2.6, 1)).toBe(null);
  expect(topOf()).toBe(null);
});

describe("findTimeClusters", () => {
  const clustersOf = (times: string[], minShare: number) =>
    findTimeClusters(
      times.map((time) => at(`2026-12-22T${time}`)),
      minShare,
    ).map(({ fromMinutes, toMinutes, share }) => [
      fromMinutes / 60,
      toMinutes / 60,
      share,
    ]);

  it("2 時間以内にまとまる時間帯を返し、離れた時刻は含めない", () => {
    expect(clustersOf(["09:00", "09:30", "10:00", "19:00"], 0.5)).toEqual([
      [9, 10, 0.75],
    ]);
  });

  it("ちょうど 2 時間は 1 つにまとまり、1 分でも超えるとまとまらない", () => {
    expect(clustersOf(["09:00", "11:00"], 1)).toEqual([[9, 11, 1]]);
    expect(clustersOf(["09:00", "11:01"], 1)).toEqual([]);
  });

  it("朝と夜のように 2 つあれば、記録の多い順に返す", () => {
    expect(
      clustersOf(["07:00", "07:30", "19:00", "19:00", "19:30"], 0.4),
    ).toEqual([
      [19, 19.5, 0.6],
      [7, 7.5, 0.4],
    ]);
  });

  it("日付をまたぐ時間帯もまとめる", () => {
    expect(clustersOf(["23:30", "00:30", "12:00"], 0.5)).toEqual([
      [23.5, 0.5, 2 / 3],
    ]);
  });

  it("記録がなければ空になる", () => {
    expect(clustersOf([], 0.5)).toEqual([]);
  });
});
