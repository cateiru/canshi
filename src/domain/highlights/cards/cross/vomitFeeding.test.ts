import { describe, expect, it } from "vitest";
import {
  addDays,
  localDateKey,
  parseDateOnly,
} from "@/domain/notifications/rules/localDate";
import {
  calorieSources,
  sameCalories,
} from "@/testing/highlights/calorieSources";
import { evaluateHighlightSet } from "@/testing/highlights/evaluateHighlightSet";
import { VOMIT_FEEDING_HIGHLIGHTS } from "./vomitFeeding";

const TODAY = "2026-12-22";
const MS_PER_MINUTE = 60 * 1000;

/** 何日前の 20 時に嘔吐したかと、ごはんから何分後か。ごはんの記録がなければ null */
type Vomit = [daysAgo: number, minutesAfterMeal: number | null];

/** 記録は、古い順に渡す */
const evaluate = (
  vomits: Vomit[],
  calories: Parameters<typeof calorieSources>[1] = [],
) =>
  evaluateHighlightSet(VOMIT_FEEDING_HIGHLIGHTS, {
    today: TODAY,
    sources: {
      vomitRecords: vomits.map(([daysAgo, minutes]) => {
        const day = localDateKey(addDays(parseDateOnly(TODAY), -daysAgo));
        const occurredAt = new Date(`${day}T20:00:00Z`);
        return {
          occurredAt,
          hasBlood: false,
          hasForeignObject: false,
          lastFedAt:
            minutes === null
              ? null
              : new Date(occurredAt.getTime() - minutes * MS_PER_MINUTE),
        };
      }),
      ...calorieSources(TODAY, calories),
    },
  });

/** 指定した種類のカード。出ていなければ undefined */
const find = (kind: string, ...args: Parameters<typeof evaluate>) =>
  evaluate(...args).find((highlight) => highlight.kind === kind);

it("嘔吐の記録がなければ、何も出さない", () => {
  expect(evaluate([], sameCalories(1, 30, 200))).toEqual([]);
});

describe("ごはんのすぐ後の嘔吐", () => {
  const kind = "vomitFeedingSoonAfterMeal";

  it("ごはんから 1 時間以内の回数を、四角の塗りで出す", () => {
    expect(
      find(kind, [
        [40, 30],
        [20, 300],
        [2, 5],
      ]),
    ).toEqual({
      kind,
      group: "attention",
      recordTypes: ["vomit", "feeding"],
      recordedAt: new Date("2026-12-20T20:00:00Z"),
      text: "嘔吐した3回のうち2回は、ごはんから1時間以内でした。",
      chart: {
        type: "count",
        filledCount: 2,
        outlinedCount: 1,
        note: "塗りは1時間以内 2回、枠はそれ以外 1回",
      },
    });
  });

  it("ごはんと同じ時刻と、ちょうど 1 時間後を含める", () => {
    expect(
      find(kind, [
        [3, 0],
        [2, 60],
        [1, 61],
      ])?.text,
    ).toBe("嘔吐した3回のうち2回は、ごはんから1時間以内でした。");
  });

  it("きょうまでの 90 日に 3 回以上あり、半分以上がごはんのすぐ後のときだけ出す", () => {
    expect(
      find(kind, [
        [90, 10],
        [10, 10],
        [0, 10],
      ]),
    ).toBe(undefined);
    expect(
      find(kind, [
        [89, 10],
        [10, 10],
        [0, 200],
      ])?.text,
    ).toBe("嘔吐した3回のうち2回は、ごはんから1時間以内でした。");
    expect(
      find(kind, [
        [4, 10],
        [3, 10],
        [2, 200],
        [1, 200],
      ])?.text,
    ).toBe("嘔吐した4回のうち2回は、ごはんから1時間以内でした。");
    expect(
      find(kind, [
        [4, 10],
        [3, 200],
        [2, 200],
      ]),
    ).toBe(undefined);
  });

  it("前にごはんの記録がない嘔吐は、「それ以外」に入れる", () => {
    expect(
      find(kind, [
        [4, null],
        [3, 10],
        [2, 10],
      ]),
    ).toMatchObject({
      text: "嘔吐した3回のうち2回は、ごはんから1時間以内でした。",
      chart: { filledCount: 2, outlinedCount: 1 },
    });
  });

  it("すべてがごはんのすぐ後なら、「すべて」と書く", () => {
    expect(
      find(kind, [
        [3, 10],
        [2, 10],
        [1, 10],
      ]),
    ).toMatchObject({
      text: "嘔吐した3回すべてが、ごはんから1時間以内でした。",
      chart: { outlinedCount: 0, note: "塗りは1時間以内 3回" },
    });
  });
});

describe("嘔吐した日のカロリー", () => {
  const kind = "vomitFeedingDayCalories";
  const vomitsOn = (...daysAgo: number[]) =>
    daysAgo.map((days): Vomit => [days, null]);

  it("嘔吐した日と、ほかの日の平均を、横棒で比べる", () => {
    expect(
      // 1 日に何度嘔吐しても、1 日と数える
      find(kind, vomitsOn(60, 20, 20, 5), [
        [60, 130],
        [20, 143],
        [5, 150],
        ...sameCalories(6, 5, 209),
      ]),
    ).toEqual({
      kind,
      group: "habit",
      recordTypes: ["vomit", "feeding"],
      recordedAt: new Date("2026-12-17T19:00:00Z"),
      text: "嘔吐した日は、カロリーが平均68kcal少なめでした。",
      chart: {
        type: "comparison",
        groups: [
          {
            title: null,
            bars: [
              {
                label: "嘔吐した日",
                value: 141,
                valueText: "141kcal",
                isEmphasized: true,
              },
              {
                label: "ほかの日",
                value: 209,
                valueText: "209kcal",
                isEmphasized: false,
              },
            ],
          },
        ],
        note: null,
      },
    });
  });

  it("差が 10% 以上のときに出し、多いときは「多め」と書く", () => {
    const textOf = (kcal: number) =>
      find(kind, vomitsOn(30, 20, 10), [
        [30, kcal],
        [20, kcal],
        [10, kcal],
        ...sameCalories(1, 5, 200),
      ])?.text;

    expect(textOf(181)).toBe(undefined);
    expect(textOf(180)).toBe(
      "嘔吐した日は、カロリーが平均20kcal少なめでした。",
    );
    expect(textOf(219)).toBe(undefined);
    expect(textOf(220)).toBe("嘔吐した日は、カロリーが平均20kcal多めでした。");
  });

  it("カロリーのわかる日が、嘔吐した日は 3 日以上、ほかの日は 5 日以上あるときだけ出す", () => {
    const vomits = vomitsOn(30, 20, 10);
    const vomitDays = [30, 20, 10].map((day) => [day, 100] as const);
    const others = sameCalories(1, 5, 200);

    expect(find(kind, vomits, [...vomitDays, ...others])).toBeDefined();
    expect(find(kind, vomits, [...vomitDays.slice(1), ...others])).toBe(
      undefined,
    );
    expect(find(kind, vomits, [...vomitDays, ...others.slice(1)])).toBe(
      undefined,
    );
  });

  it("きのうまでの 90 日で比べ、途中のきょうは使わない", () => {
    const others = sameCalories(1, 5, 200);
    const calories = (firstDay: number) => [
      [firstDay, 100] as const,
      [20, 100] as const,
      [10, 100] as const,
      ...others,
    ];

    expect(find(kind, vomitsOn(90, 20, 10), calories(90))).toBeDefined();
    expect(find(kind, vomitsOn(91, 20, 10), calories(91))).toBe(undefined);
    expect(find(kind, vomitsOn(20, 10, 0), calories(0))).toBe(undefined);
  });

  it("嘔吐の記録を始める前の日は、比べない", () => {
    const calories = [
      [30, 100] as const,
      [20, 100] as const,
      [10, 100] as const,
      ...sameCalories(5, 4, 200),
    ];

    expect(find(kind, vomitsOn(30, 20, 10), [...calories, [31, 200]])).toBe(
      undefined,
    );
    expect(
      find(kind, vomitsOn(30, 20, 10), [...calories, [29, 200]]),
    ).toBeDefined();
  });
});
