import { describe, expect, it } from "vitest";
import type { HighlightPoopRecord } from "@/domain/highlights/sources";
import {
  addDays,
  localDateToUtcMidnight,
  parseDateOnly,
} from "@/domain/notifications/rules/localDate";
import { evaluateHighlightSet } from "@/testing/highlights/evaluateHighlightSet";
import { POOP_COUNT_HIGHLIGHTS } from "./counts";

/** 火曜日 */
const TODAY = "2026-12-22";

/** `daysAgo` 日前のうんち */
const poop = (
  daysAgo: number,
  amount: string | null = null,
): HighlightPoopRecord => ({
  occurredAt: localDateToUtcMidnight(addDays(parseDateOnly(TODAY), -daysAgo)),
  consistency: "normal",
  amount,
  color: null,
  hasBlood: false,
  hasForeignObject: false,
});

/** `firstDaysAgo` 日前から 1 日ずつ、`counts` の回数だけ記録したもの */
const daily = (firstDaysAgo: number, counts: number[]) =>
  counts.flatMap((count, index) =>
    Array.from({ length: count }, () => poop(firstDaysAgo - index)),
  );

/** 指定した種類のカード。出ていなければ undefined。記録は古い順に渡す */
const find = (kind: string, poopRecords: HighlightPoopRecord[]) =>
  evaluateHighlightSet(POOP_COUNT_HIGHLIGHTS, {
    today: TODAY,
    sources: { poopRecords },
  }).find((highlight) => highlight.kind === kind);

/** 1 日に 1 回ずつの、前の 7 日 */
const PREVIOUS_WEEK = daily(14, [1, 1, 1, 1, 1, 1, 1]);

describe("先週との、回数の違い", () => {
  const kind = "poopWeekCountChanged";

  it("差が 3 回になったら、きのうまでの 7 日と、その前の 7 日を比べて出す", () => {
    expect(find(kind, [...PREVIOUS_WEEK, ...daily(7, [1, 1, 1, 1, 1])])).toBe(
      undefined,
    );
    expect(
      find(kind, [
        ...PREVIOUS_WEEK,
        ...daily(7, [1, 1, 1, 1]),
        // 途中のきょうは数えない
        poop(0),
      ]),
    ).toEqual({
      kind,
      group: "difference",
      recordTypes: ["poop"],
      recordedAt: poop(4).occurredAt,
      text: "回数が、先週より3回少なめです。",
      chart: {
        type: "comparison",
        groups: [
          {
            title: null,
            bars: [
              {
                label: "この7日",
                value: 4,
                valueText: "4回",
                isEmphasized: true,
              },
              {
                label: "前の7日",
                value: 7,
                valueText: "7回",
                isEmphasized: false,
              },
            ],
          },
        ],
        note: null,
      },
    });
  });

  it("増えたときは「多め」と伝える", () => {
    expect(
      find(kind, [...PREVIOUS_WEEK, ...daily(7, [2, 2, 2, 1, 1, 1, 1])])?.text,
    ).toBe("回数が、先週より3回多めです。");
  });

  it("前の 7 日の途中から記録を始めたねこは、比べられないため出さない", () => {
    const current = daily(7, [2, 2, 2, 2, 2, 2, 2]);

    expect(find(kind, [poop(13), ...current])).toBe(undefined);
    expect(find(kind, [poop(14), ...current])).not.toBe(undefined);
  });

  it("どちらかの 7 日に記録がなければ出さない", () => {
    expect(find(kind, PREVIOUS_WEEK)).toBe(undefined);
    expect(find(kind, [poop(20), ...daily(7, [1, 1, 1, 1])])).toBe(undefined);
  });
});

describe("「ふつう」ではない量", () => {
  const kind = "poopUnusualAmount";
  /** 7 日前から順に、1 日に 1 回か 2 回ずつ記録する */
  const findAmounts = (...amounts: (string | null)[]) =>
    find(
      kind,
      amounts.map((amount, index) =>
        poop(7 - Math.floor((index * 7) / amounts.length), amount),
      ),
    );

  it("「ふつう」以外が半分以上なら、回数を帯にする", () => {
    expect(
      findAmounts(
        "少なめ",
        "少なめ",
        "ふつう",
        " 少なめ",
        "ふつう",
        "少なめ",
        "ふつう",
      ),
    ).toMatchObject({
      group: "difference",
      recordedAt: poop(2).occurredAt,
      text: "「少なめ」のうんちが、この7日で4回ありました。",
      chart: {
        type: "share",
        segments: [
          { label: "少なめ", value: 4, valueText: "4回", isEmphasized: true },
          { label: "ふつう", value: 3, valueText: "3回", isEmphasized: false },
        ],
      },
    });
  });

  it("「少なめ」と「多め」の両方があれば、合わせて数えて並べる", () => {
    const amounts = ["多め", "少なめ", "多め", "少なめ"];
    const usual = ["ふつう", "ふつう", "ふつう", "ふつう"];

    expect(findAmounts(...amounts, ...usual)?.text).toBe(
      "「少なめ」「多め」のうんちが、この7日で4回ありました。",
    );
    expect(findAmounts(...amounts, ...usual, "ふつう")).toBe(undefined);
  });

  it("量のわかる記録が 7 回に満たなければ出さない。ほかの書き方の量は使わない", () => {
    const amounts = Array<string>(6).fill("少なめ");

    expect(findAmounts(...amounts, null, "少ない", "普通")).toBe(undefined);
    expect(findAmounts(...amounts, "少なめ")).toMatchObject({
      text: "「少なめ」のうんちが、この7日で7回ありました。",
      chart: { segments: [{ label: "少なめ" }] },
    });
  });
});

describe("1 日の平均の回数", () => {
  const kind = "poopDailyCount";

  it("きのうまでの 7 日の、日ごとの回数を縦棒にする", () => {
    const highlight = find(kind, [
      ...PREVIOUS_WEEK,
      ...daily(7, [1, 1, 2, 1, 0, 3, 1]),
      poop(0),
    ]);

    expect(highlight).toMatchObject({
      group: "habit",
      recordedAt: poop(1).occurredAt,
      text: "1日平均1.3回です。",
      chart: { type: "column", average: null },
    });
    const chart = highlight?.chart;
    const columns = chart?.type === "column" ? chart.columns : [];
    expect(columns.map(({ label, value }) => [label, value])).toEqual([
      ["火", 1],
      ["水", 1],
      ["木", 2],
      ["金", 1],
      ["土", 0],
      ["日", 3],
      ["月", 1],
    ]);
    expect(columns.filter(({ isEmphasized }) => isEmphasized)).toEqual([
      { label: "月", value: 1, valueText: "1回", isEmphasized: true },
    ]);
  });

  it("記録を始めて 7 日に満たなければ出さない", () => {
    const week = [1, 1, 1, 1, 1, 1, 1];

    expect(find(kind, daily(7, week))?.text).toBe("1日平均1回です。");
    expect(find(kind, daily(6, week))).toBe(undefined);
  });

  it("先週と回数が違うときは、違いのカードだけを出す", () => {
    const changed = [...PREVIOUS_WEEK, ...daily(7, [1, 1, 1, 1])];

    expect(find("poopWeekCountChanged", changed)).not.toBe(undefined);
    expect(find(kind, changed)).toBe(undefined);
  });

  it("この 7 日に記録がなければ出さない", () => {
    expect(find(kind, PREVIOUS_WEEK)).toBe(undefined);
  });
});
