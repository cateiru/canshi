import { describe, expect, it } from "vitest";
import {
  localDateKey,
  parseDateOnly,
} from "@/domain/notifications/rules/localDate";
import {
  addYears,
  aroundYearsAgo,
  daysInPeriod,
  differenceRatio,
  findDailyTimes,
  findSingleTop,
  findTimeClusters,
  isChangedBy,
  isInPeriod,
  latestRun,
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

it("isChangedBy は、増えたときも減ったときも割合の大きさで比べる", () => {
  expect(isChangedBy(0.05, 420, 400)).toBe(true);
  expect(isChangedBy(0.05, 380, 400)).toBe(true);
  expect(isChangedBy(0.05, 419, 400)).toBe(false);
  expect(isChangedBy(0.05, 3, 0)).toBe(false);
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

  it("記録のある日が足りない時間帯は除く。日付をまたぐときは、またいだ先も同じ日と数える", () => {
    const countOf = (minDays: number, ...dateTimes: string[]) =>
      findTimeClusters(dateTimes.map(at), 1, minDays).length;
    const days = ["2026-12-20T09:00", "2026-12-20T09:30", "2026-12-22T10:00"];

    expect(countOf(2, ...days)).toBe(1);
    expect(countOf(3, ...days)).toBe(0);
    expect(countOf(2, "2026-12-20T23:30", "2026-12-21T00:30")).toBe(0);
  });

  it("記録がなければ空になる", () => {
    expect(clustersOf([], 0.5)).toEqual([]);
  });
});

describe("findDailyTimes", () => {
  /** 日ごとの時刻から、ふだんの時刻を「7:30」の形で求める */
  const timesOf = (...days: string[][]) =>
    findDailyTimes(
      days.flatMap((times, index) =>
        times.map((time) =>
          at(`2026-12-${String(index + 1).padStart(2, "0")}T${time}`),
        ),
      ),
    ).map(
      (minutes) =>
        `${Math.floor(minutes / 60)}:${String(minutes % 60).padStart(2, "0")}`,
    );
  const repeat = (count: number, times: string[]) =>
    Array.from({ length: count }, () => times);

  it("朝と夜のように 2 つあれば、早い順に中央値を返す", () => {
    expect(
      timesOf(["19:00", "06:50"], ["07:00", "19:05"], ["08:40", "18:55"]),
    ).toEqual(["7:00", "19:00"]);
  });

  it("記録のある日の半分より多くの日にある時間帯だけを数える", () => {
    const morning = ["07:00", "07:10", "07:20"];
    /** 4 日のうち `count` 日だけ、昼にも記録する */
    const withNoon = (count: number) =>
      timesOf(
        ...repeat(count, [...morning, "12:00"]),
        ...repeat(4 - count, morning),
      );

    expect(withNoon(2)).toEqual(["7:10"]);
    expect(withNoon(3)).toEqual(["7:10", "12:00"]);
  });

  it("1 日 1 回の記録が広い時間に散らばっていても、2 つには分けない", () => {
    expect(timesOf(["06:00"], ["06:30"], ["09:00"], ["09:30"])).toEqual([]);
  });

  it("1 日に集中した記録より、多くの日にある記録を選ぶ", () => {
    expect(
      timesOf(
        ["07:00", "08:50", "09:00", "09:10", "09:20"],
        ...repeat(9, ["07:00", "19:00"]),
      ),
    ).toEqual(["7:00", "19:00"]);
  });

  it("時間帯に入る記録が、8 割に満たなければ空にする", () => {
    const days = (others: string[]) => [
      ...repeat(4, ["07:00"]),
      ["07:00", ...others],
    ];

    expect(timesOf(...days([]), ["12:00"])).toEqual(["7:00"]);
    expect(timesOf(...days(["12:00"]), ["15:00"])).toEqual([]);
  });

  it("時間帯が 5 つ以上あれば空にする", () => {
    const times = ["06:00", "10:00", "14:00", "18:00", "22:00"];

    expect(timesOf(times, times)).toEqual([]);
    expect(timesOf(times.slice(1), times.slice(1))).toHaveLength(4);
  });

  it("日付をまたぐ時間帯は、またいだ先の時刻も同じ日の 1 回と数える", () => {
    expect(timesOf(["23:50"], [], ["00:10", "23:55"], [], ["00:20"])).toEqual([
      "0:10",
    ]);
  });

  it("記録がなければ空になる", () => {
    expect(timesOf()).toEqual([]);
  });
});

describe("いちばん新しいものから続いているもの", () => {
  const isOdd = (value: number) => value % 2 === 1;

  it("当てはまるもの・当てはまらないもののどちらでも、続いている分だけを返す", () => {
    expect(latestRun([1, 2, 3, 5], isOdd)).toEqual([3, 5]);
    expect(latestRun([1, 3, 2, 4], isOdd)).toEqual([2, 4]);
  });

  it("すべて続いていればすべて、1 つもなければ空を返す", () => {
    expect(latestRun([1, 3], isOdd)).toEqual([1, 3]);
    expect(latestRun([], isOdd)).toEqual([]);
  });
});

describe("何年か前・後の同じ日", () => {
  it.each([
    ["2026-12-22", -1, "2025-12-22"],
    ["2024-12-22", 2, "2026-12-22"],
    ["2024-02-29", 1, "2025-02-28"],
    ["2024-02-29", 4, "2028-02-29"],
    ["2028-02-29", -1, "2027-02-28"],
    ["2025-02-28", -1, "2024-02-28"],
  ])("%s の %s 年後は %s", (day, years, expected) => {
    expect(localDateKey(addYears(parseDateOnly(day), years))).toBe(expected);
  });

  it.each([
    ["2026-12-22", 1, "2025-12-21", "2025-12-23"],
    ["2027-01-01", 2, "2024-12-31", "2025-01-02"],
    ["2025-02-28", 1, "2024-02-27", "2024-02-29"],
  ])(
    "%s の %s 年前の前後 1 日は、%s から %s まで",
    (today, years, from, to) => {
      const period = aroundYearsAgo(parseDateOnly(today), years);

      expect([period.from, period.to].map(localDateKey)).toEqual([from, to]);
    },
  );
});
