import { describe, expect, it } from "vitest";
import type { HighlightVomitRecord } from "@/domain/highlights/sources";
import {
  addDays,
  localDateToUtcMidnight,
  parseDateOnly,
} from "@/domain/notifications/rules/localDate";
import { evaluateHighlightSet } from "@/testing/highlights/evaluateHighlightSet";
import { VOMIT_RECENT_HIGHLIGHTS } from "./recent";

/** 火曜日 */
const TODAY = "2026-12-22";

/** `daysAgo` 日前の嘔吐 */
const vomit = (
  daysAgo: number,
  values: Partial<HighlightVomitRecord> = {},
): HighlightVomitRecord => ({
  occurredAt: localDateToUtcMidnight(addDays(parseDateOnly(TODAY), -daysAgo)),
  hasBlood: false,
  hasForeignObject: false,
  lastFedAt: null,
  ...values,
});

const evaluate = (vomitRecords: HighlightVomitRecord[]) =>
  evaluateHighlightSet(VOMIT_RECENT_HIGHLIGHTS, {
    today: TODAY,
    sources: { vomitRecords },
  });

/** 指定した種類のカード。出ていなければ undefined。記録は、何日前かを古い順に渡す */
const find = (kind: string, ...daysAgo: number[]) =>
  evaluate(daysAgo.map((days) => vomit(days))).find(
    (highlight) => highlight.kind === kind,
  );

it("記録がなければ、何も出さない", () => {
  expect(evaluate([])).toEqual([]);
});

describe("前の 30 日より増えた", () => {
  const kind = "vomitCountIncreased";

  it("差が 2 回になったら、きょうまでの 30 日と、その前の 30 日を比べて出す", () => {
    expect(find(kind, 59, 29, 0)).toBe(undefined);
    expect(find(kind, 59, 29, 10, 0)).toEqual({
      kind,
      group: "attention",
      recordTypes: ["vomit"],
      recordedAt: vomit(0).occurredAt,
      text: "前の30日より2回増えています。",
      chart: {
        type: "comparison",
        groups: [
          {
            title: null,
            bars: [
              {
                label: "この30日",
                value: 3,
                valueText: "3回",
                isEmphasized: true,
              },
              {
                label: "前の30日",
                value: 1,
                valueText: "1回",
                isEmphasized: false,
              },
            ],
          },
        ],
        note: null,
      },
    });
    // 30 日前の記録は、前の 30 日に入る
    expect(find(kind, 59, 30, 10, 0)).toBe(undefined);
  });

  it("記録を始めてから 60 日たっていなければ、比べられないため出さない", () => {
    expect(find(kind, 58, 20, 10, 0)).toBe(undefined);
    expect(find(kind, 59, 20, 10, 0)).not.toBe(undefined);
    // 前の 30 日に記録がなくても、それより前から記録していれば 0 回と比べる
    expect(find(kind, 60, 10, 0)?.chart).toMatchObject({
      groups: [{ bars: [{ valueText: "2回" }, { valueText: "0回" }] }],
    });
  });

  it("減ったときは出さない", () => {
    expect(find(kind, 59, 50, 40, 0)).toBe(undefined);
  });
});

describe("前の 30 日より減った", () => {
  const kind = "vomitCountDecreased";

  it("差が 2 回になったら、いつもとの違いとして出す", () => {
    expect(find(kind, 59, 40, 0)).toBe(undefined);
    expect(find(kind, 59, 50, 40, 0)).toMatchObject({
      group: "difference",
      recordedAt: vomit(0).occurredAt,
      text: "前の30日より2回減っています。",
      chart: {
        groups: [{ bars: [{ valueText: "1回" }, { valueText: "3回" }] }],
      },
    });
  });

  it("この 30 日に 1 回もなくても出す", () => {
    expect(find(kind, 59, 30)).toMatchObject({
      recordedAt: vomit(30).occurredAt,
      text: "前の30日より2回減っています。",
    });
    expect(find(kind, 61, 60)).toBe(undefined);
  });

  it("記録を始めてから 60 日たっていないときと、増えたときは出さない", () => {
    expect(find(kind, 58, 50, 40, 0)).toBe(undefined);
    expect(find(kind, 59, 29, 10, 0)).toBe(undefined);
  });
});

describe("この 7 日で何度もあった", () => {
  const kind = "vomitFrequentWeek";

  it("3 回になったら、きょうまでの 7 日のあった日に印を付ける", () => {
    expect(find(kind, 7, 5, 0)).toBe(undefined);

    const highlight = find(kind, 7, 5, 2, 0);
    expect(highlight).toMatchObject({
      group: "attention",
      recordedAt: vomit(0).occurredAt,
      text: "この7日で3回ありました。",
      chart: { type: "weekday", mark: "fill" },
    });
    const chart = highlight?.chart;
    expect(chart?.type === "weekday" && chart.days).toEqual([
      { date: "2026-12-16", isMarked: false },
      { date: "2026-12-17", isMarked: true },
      { date: "2026-12-18", isMarked: false },
      { date: "2026-12-19", isMarked: false },
      { date: "2026-12-20", isMarked: true },
      { date: "2026-12-21", isMarked: false },
      { date: "2026-12-22", isMarked: true },
    ]);
  });

  it("日ではなく、記録の数で数える", () => {
    expect(find(kind, 6, 6, 6)?.text).toBe("この7日で3回ありました。");
  });
});

describe.each([
  ["vomitBlood", "血", { hasBlood: true }],
  ["vomitForeignObject", "異物", { hasForeignObject: true }],
])("%s", (kind, name, mixed) => {
  const findMixed = (...records: HighlightVomitRecord[]) =>
    evaluate(records).find((highlight) => highlight.kind === kind);

  it("きょうまでの 30 日の、混じっていた記録だけを数える", () => {
    expect(
      findMixed(vomit(30, mixed), vomit(29, mixed), vomit(1)),
    ).toMatchObject({
      group: "attention",
      recordedAt: vomit(29).occurredAt,
      text: `${name}が混じった嘔吐が、この30日で1回ありました。`,
      chart: {
        type: "day",
        startLabel: "11月23日",
        endLabel: "きょう",
        markedLabel: "11月23日",
      },
    });
    expect(findMixed(vomit(13, mixed), vomit(0, mixed))).toMatchObject({
      text: `${name}が混じった嘔吐が、この30日で2回ありました。`,
      chart: { markedLabel: null },
    });
  });

  it("混じっていた記録が 30 日より前にしかなければ出さない", () => {
    expect(findMixed(vomit(30, mixed), vomit(1))).toBe(undefined);
  });
});

describe("最後の嘔吐から", () => {
  const kind = "vomitElapsed";

  it("ふだんの間隔より長くたったら、今回とふだんを比べて出す", () => {
    // 20 日と 16 日あいている
    expect(find(kind, 54, 34, 18)).toBe(undefined);
    expect(find(kind, 55, 35, 19)).toMatchObject({
      group: "difference",
      recordedAt: vomit(19).occurredAt,
      text: "最後の嘔吐から、19日たちました。",
      chart: {
        type: "comparison",
        groups: [
          {
            title: null,
            bars: [
              { label: "今回", valueText: "19日", isEmphasized: true },
              { label: "ふだん", valueText: "18日", isEmphasized: false },
            ],
          },
        ],
      },
    });
  });

  it("ふだんの間隔は、直近の 5 つから決める", () => {
    // 200 日のあと、10 日ずつあいている
    expect(find(kind, 261, 61, 51, 41, 31, 21, 11)?.chart).toMatchObject({
      groups: [{ bars: [{ valueText: "11日" }, { valueText: "10日" }] }],
    });
  });

  it("同じ日の記録は 1 回とみなし、記録のある日が 3 日に満たなければ出さない", () => {
    expect(find(kind, 60, 60, 40)).toBe(undefined);
    expect(find(kind, 60, 50, 50, 40)?.chart).toMatchObject({
      groups: [{ bars: [{ valueText: "40日" }, { valueText: "10日" }] }],
    });
  });

  it("この 7 日で 3 回以上あるあいだは、「この7日で」だけを出す", () => {
    expect(find(kind, 6, 5, 4)).toBe(undefined);
    expect(find(kind, 7, 6, 5)?.text).toBe("最後の嘔吐から、5日たちました。");
  });

  it("1 年たったら出さない", () => {
    expect(find(kind, 400, 380, 364)?.text).toBe(
      "最後の嘔吐から、364日たちました。",
    );
    expect(find(kind, 400, 380, 365)).toBe(undefined);
  });
});
