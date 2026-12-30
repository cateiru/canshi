import { describe, expect, it } from "vitest";
import type {
  HighlightColumnChart,
  HighlightWeekdayChart,
} from "@/domain/highlights/charts";
import type { HighlightBrushingRecord } from "@/domain/highlights/sources";
import { brushingRecord } from "@/testing/highlights/brushingRecord";
import { evaluateHighlightSet } from "@/testing/highlights/evaluateHighlightSet";
import { BRUSHING_HABIT_HIGHLIGHTS } from "./habits";

const TODAY = "2026-12-22";

const evaluate = (records: HighlightBrushingRecord[], today = TODAY) =>
  evaluateHighlightSet(BRUSHING_HABIT_HIGHLIGHTS, {
    today,
    sources: { brushingRecords: records },
  });

/** 指定した種類のカード。出ていなければ undefined */
const find = (kind: string, ...args: Parameters<typeof evaluate>) =>
  evaluate(...args).find((highlight) => highlight.kind === kind);

/** 縦棒のラベルと値。色を付けたものは、値の文字も並べる */
const columnsOf = (highlight: ReturnType<typeof find>) => {
  const chart = highlight?.chart as HighlightColumnChart;
  return chart.columns.map(({ label, value, valueText, isEmphasized }) =>
    isEmphasized ? [label, value, valueText] : [label, value],
  );
};

it("記録がなければ、何も出さない", () => {
  expect(evaluate([])).toEqual([]);
});

describe("この 7 日の回数", () => {
  const kind = "brushingWeekCount";

  it("きょうを含む 7 日の回数を、曜日の丸で伝える", () => {
    const highlight = find(
      kind,
      ["2026-12-15", "2026-12-17", "2026-12-20"].map((date) =>
        brushingRecord(date),
      ),
    );

    expect(highlight).toMatchObject({
      group: "habit",
      recordTypes: ["brushing"],
      recordedAt: new Date("2026-12-20T20:00:00Z"),
      text: "この7日で2回ブラッシングしました。",
      chart: { type: "weekday", mark: "check" },
    });
    const chart = highlight?.chart as HighlightWeekdayChart;
    expect(chart.days.map(({ isMarked }) => isMarked)).toEqual([
      false,
      true,
      false,
      false,
      true,
      false,
      false,
    ]);
  });

  it("7 日のはじめの日の記録から出す", () => {
    expect(find(kind, [brushingRecord("2026-12-16")])).toBeDefined();
    expect(find(kind, [brushingRecord("2026-12-15")])).toBe(undefined);
  });
});

describe("週に 1 回以上の続き", () => {
  const kind = "brushingWeeklyStreak";
  /** きょうから `weeksAgo` 週前の、週のはじめの日 */
  const weekStart = (weeksAgo: number) => {
    const at = new Date("2026-12-16T00:00:00Z");
    at.setUTCDate(at.getUTCDate() - weeksAgo * 7);
    return brushingRecord(at.toISOString().slice(0, 10));
  };
  /** 古い週から順に、`count` 週 */
  const weeks = (count: number) =>
    Array.from({ length: count }, (_, index) => weekStart(count - 1 - index));

  it("続いている週の数と、5 週までの回数を縦棒で伝える", () => {
    const highlight = find(kind, [
      ...weeks(6),
      brushingRecord("2026-12-18"),
      brushingRecord("2026-12-18"),
    ]);

    expect(highlight).toMatchObject({
      group: "habit",
      recordTypes: ["brushing"],
      recordedAt: new Date("2026-12-18T20:00:00Z"),
      text: "6週続けて、週に1回以上できています。",
    });
    expect(columnsOf(highlight)).toEqual([
      ["4週前", 1],
      ["3週前", 1],
      ["2週前", 1],
      ["先週", 1],
      ["今週", 3, "3回"],
    ]);
  });

  it("3 週続いたら出し、記録のない週で数えるのをやめる", () => {
    expect(find(kind, weeks(2))).toBe(undefined);
    expect(find(kind, [weekStart(3), ...weeks(2)])).toBe(undefined);
    expect(columnsOf(find(kind, [weekStart(4), ...weeks(3)]))).toEqual([
      ["2週前", 1],
      ["先週", 1],
      ["今週", 1, "1回"],
    ]);
  });

  it("この 7 日にまだ記録がなければ出さない", () => {
    expect(find(kind, weeks(4).slice(0, -1))).toBe(undefined);
  });

  it("読んだ期間のはじめまで続いていれば、「以上」を付ける", () => {
    // 2026-01-01 から 2026-12-22 までは 356 日で、50 週と 6 日
    expect(find(kind, weeks(49))?.text).toBe(
      "49週続けて、週に1回以上できています。",
    );
    expect(find(kind, weeks(50))?.text).toBe(
      "50週以上続けて、週に1回以上できています。",
    );
  });
});

describe("抜け毛の多い月", () => {
  const kind = "brushingHeavyMonths";
  /** 1 月から順に、月ごとの「多い」の回数。null は、抜け毛の量を入力していない月 */
  const byMonth = (...counts: (number | null)[]) =>
    counts.flatMap((count, index) => {
      const dateOf = (day: number) =>
        `2026-${String(index + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
      return count === null
        ? [brushingRecord(dateOf(1))]
        : [
            brushingRecord(dateOf(1), { shedAmount: "usual" }),
            ...Array.from({ length: count }, (_, day) =>
              brushingRecord(dateOf(day + 2), { shedAmount: "more" }),
            ),
          ];
    });

  it("「多い」が多かった月を並べ、いちばん多い月に色を付ける", () => {
    const highlight = find(kind, byMonth(0, 1, 3, 6, 3, 1, 0, 1, 2, 3, 5, 2));

    expect(highlight).toMatchObject({
      group: "habit",
      recordTypes: ["brushing"],
      recordedAt: new Date("2026-12-03T20:00:00Z"),
      text: "抜け毛は、4月と11月に多めです。",
    });
    expect(columnsOf(highlight)).toEqual([
      ["1月", 0],
      ["2月", 1],
      ["3月", 3],
      ["4月", 6, "6回"],
      ["5月", 3],
      ["6月", 1],
      ["7月", 0],
      ["8月", 1],
      ["9月", 2],
      ["10月", 3],
      ["11月", 5],
      ["12月", 2],
    ]);
  });

  it("いちばん多い月の 3 分の 2 以上ある月だけを並べる", () => {
    const textOf = (...counts: number[]) =>
      find(kind, byMonth(...counts))?.text;

    expect(textOf(0, 0, 0, 6, 0, 0, 3)).toBe("抜け毛は、4月に多めです。");
    expect(textOf(0, 0, 0, 6, 0, 0, 4)).toBe("抜け毛は、4月と7月に多めです。");
  });

  it("いちばん多い月が 2 つあれば、新しいほうにだけ色を付ける", () => {
    const highlight = find(kind, byMonth(0, 0, 5, 5, 0, 0));

    expect(highlight?.text).toBe("抜け毛は、3月と4月に多めです。");
    expect(columnsOf(highlight).slice(2, 4)).toEqual([
      ["3月", 5],
      ["4月", 5, "5回"],
    ]);
  });

  it("どの月も同じくらいなら出さない", () => {
    // 7 か月のうち 3 か月までは「多め」。6 か月のうち 3 か月は、半分になるため出さない
    expect(find(kind, byMonth(3, 3, 3, 0, 0, 0, 0))?.text).toBe(
      "抜け毛は、1月と2月と3月に多めです。",
    );
    expect(find(kind, byMonth(3, 3, 3, 0, 0, 0))).toBe(undefined);
    expect(find(kind, byMonth(3, 3, 3, 3, 0, 0, 0, 0, 0, 0, 0, 0))).toBe(
      undefined,
    );
  });

  it("いちばん多い月が 3 回に満たなければ出さない", () => {
    expect(find(kind, byMonth(0, 0, 0, 2, 0, 0))).toBe(undefined);
    expect(find(kind, byMonth(0, 0, 0, 3, 0, 0))).toBeDefined();
  });

  it("量を入力した月が 6 か月に満たなければ出さず、入力のない月は 0 回と分ける", () => {
    expect(find(kind, byMonth(0, null, 0, 3, 0, 0))).toBe(undefined);
    expect(
      columnsOf(find(kind, byMonth(0, null, 0, 3, 0, 0, 0))).slice(0, 4),
    ).toEqual([
      ["1月", 0],
      ["2月", null],
      ["3月", 0],
      ["4月", 3, "3回"],
    ]);
  });
});

describe("1 回の長さ", () => {
  const kind = "brushingAverageDuration";
  const timed = (date: string, durationMinutes: number | null) =>
    brushingRecord(date, { durationMinutes });

  it("新しいほうから 6 回の平均と、記録ごとの縦棒で伝える", () => {
    const highlight = find(kind, [
      timed("2026-12-01", 60),
      timed("2026-12-03", 10),
      timed("2026-12-06", 12),
      timed("2026-12-10", 14),
      timed("2026-12-13", 10),
      timed("2026-12-17", 15),
      timed("2026-12-20", 10),
      timed("2026-12-21", null),
    ]);

    expect(highlight).toMatchObject({
      group: "habit",
      recordTypes: ["brushing"],
      recordedAt: new Date("2026-12-20T20:00:00Z"),
      text: "1回の長さは、平均12分です。",
    });
    expect(columnsOf(highlight)).toEqual([
      ["12/3", 10],
      ["12/6", 12],
      ["12/10", 14],
      ["12/13", 10],
      ["12/17", 15],
      ["12/20", 10, "10分"],
    ]);
  });

  it("この 90 日に、時間のある記録が 3 回以上あれば出す", () => {
    const recent = [timed("2026-12-01", 10), timed("2026-12-20", 10)];

    expect(find(kind, [timed("2026-12-10", null), ...recent])).toBe(undefined);
    expect(find(kind, [timed("2026-09-23", 10), ...recent])).toBe(undefined);
    expect(find(kind, [timed("2026-09-24", 10), ...recent])).toBeDefined();
  });
});
