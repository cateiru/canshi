import { describe, expect, it } from "vitest";
import type { HighlightCleaningTarget } from "@/domain/highlights/sources";
import {
  addDays,
  localDateKey,
  parseDateOnly,
} from "@/domain/notifications/rules/localDate";
import { combineDateTimeUtc } from "@/shared/datetime";
import { cleaningTarget } from "@/testing/highlights/cleaningTarget";
import { evaluateHighlightSet } from "@/testing/highlights/evaluateHighlightSet";
import { CLEANING_HABIT_HIGHLIGHTS } from "./habits";

/** 「この30日」は 11 月 23 日から */
const TODAY = "2026-12-22";

/** `dates` の 20 時に掃除した対象。省略すると 3 日ごと */
const cleaned = (
  name: string,
  dates: string[],
  values: Partial<HighlightCleaningTarget> = {},
) =>
  cleaningTarget(name, dates.at(-1) ?? null, {
    performedAts: dates.map((date) => combineDateTimeUtc(date, "20:00")),
    ...values,
  });

/** `last` までの、`intervals` 日ずつあけた日 */
function datesUntil(last: string, intervals: number[]): string[] {
  const days = [parseDateOnly(last)];
  for (const interval of intervals.toReversed()) {
    days.unshift(addDays(days[0], -interval));
  }
  return days.map(localDateKey);
}

const evaluate = (...cleaningTargets: HighlightCleaningTarget[]) =>
  evaluateHighlightSet(CLEANING_HABIT_HIGHLIGHTS, {
    today: TODAY,
    sources: { cleaningTargets },
  });

const find = (kind: string, ...targets: HighlightCleaningTarget[]) =>
  evaluate(...targets).find((highlight) => highlight.kind === kind);

it("掃除の記録がなければ、何も出さない", () => {
  expect(evaluate()).toEqual([]);
  expect(evaluate(cleaningTarget("猫砂", null))).toEqual([]);
});

describe("設定より長い間隔", () => {
  const kind = "cleaningIntervalExceeded";
  const textOf = (...targets: HighlightCleaningTarget[]) =>
    find(kind, ...targets)?.text;

  it("ふだんの間隔を、設定した頻度と並べて出す", () => {
    expect(
      find(kind, cleaned("猫砂", datesUntil("2026-12-20", [4, 4, 4, 4]))),
    ).toEqual({
      kind,
      group: "difference",
      recordTypes: ["cleaning"],
      recordedAt: new Date("2026-12-20T20:00:00Z"),
      text: "「猫砂」は、設定より1日長めの間隔です。",
      chart: {
        type: "comparison",
        groups: [
          {
            title: null,
            bars: [
              {
                label: "実際",
                value: 4,
                valueText: "4日",
                isEmphasized: true,
              },
              {
                label: "設定",
                value: 3,
                valueText: "3日",
                isEmphasized: false,
              },
            ],
          },
        ],
        note: null,
      },
    });
  });

  it("記録のある日が 5 日に満たなければ出さず、同じ日の記録は 1 回とみなす", () => {
    const dates = datesUntil("2026-12-20", [4, 4, 4]);

    expect(textOf(cleaned("猫砂", dates))).toBe(undefined);
    expect(textOf(cleaned("猫砂", [...dates, "2026-12-20"]))).toBe(undefined);
  });

  it("差が 1 日に満たなければ、丸めて 1 日になっても出さない", () => {
    expect(
      textOf(cleaned("猫砂", datesUntil("2026-12-20", [4, 4, 4, 3]))),
    ).toBe(undefined);
    expect(
      textOf(cleaned("猫砂", datesUntil("2026-12-20", [4, 4, 4, 5]))),
    ).toBe("「猫砂」は、設定より1日長めの間隔です。");
  });

  it("直近の 5 つの間隔だけで比べる", () => {
    const recent = [3, 3, 3, 3, 3];

    expect(
      textOf(cleaned("猫砂", datesUntil("2026-12-20", [30, 30, ...recent]))),
    ).toBe(undefined);
    expect(
      textOf(cleaned("猫砂", datesUntil("2026-12-20", [1, 1, 5, 5, 5, 5, 5]))),
    ).toBe("「猫砂」は、設定より2日長めの間隔です。");
  });

  it("月ごとの頻度は、間隔ごとに予定日までの日数を求めて比べ、設定した値を添える", () => {
    const monthly = (dates: string[]) =>
      cleaned("給水器", dates, { frequencyUnit: "months", frequencyValue: 1 });

    // 予定日どおり。月の日数が違っても、長めとはみなさない
    expect(
      textOf(
        monthly([
          "2026-07-20",
          "2026-08-20",
          "2026-09-20",
          "2026-10-20",
          "2026-11-20",
          "2026-12-20",
        ]),
      ),
    ).toBe(undefined);
    // 予定日より 4 日ずつ遅い
    const highlight = find(
      kind,
      monthly([
        "2026-08-04",
        "2026-09-08",
        "2026-10-12",
        "2026-11-16",
        "2026-12-20",
      ]),
    );
    expect(highlight?.text).toBe("「給水器」は、設定より4日長めの間隔です。");
    expect(highlight?.chart).toMatchObject({
      groups: [{ bars: [{ valueText: "35日" }, { valueText: "31日" }] }],
      note: "設定は1ヶ月ごと",
    });
  });

  it("いくつもあれば、差がいちばん大きいものを伝える", () => {
    expect(
      textOf(
        cleaned("猫砂", datesUntil("2026-12-20", [4, 4, 4, 4])),
        cleaned("給水器", datesUntil("2026-12-20", [10, 10, 10, 10]), {
          frequencyValue: 7,
        }),
      ),
    ).toBe("「給水器」は、設定より3日長めの間隔です。");
  });

  it("予定日を 30 日より長く過ぎた対象は、使っていないとみなして出さない", () => {
    const intervals = [4, 4, 4, 4];

    expect(textOf(cleaned("猫砂", datesUntil("2026-11-19", intervals)))).toBe(
      "「猫砂」は、設定より1日長めの間隔です。",
    );
    expect(textOf(cleaned("猫砂", datesUntil("2026-11-18", intervals)))).toBe(
      undefined,
    );
    // 先の日付の記録があっても、きょうまでの記録で決める
    expect(
      textOf(
        cleaned("猫砂", datesUntil("2026-11-18", intervals), {
          lastPerformedAt: new Date("2026-12-24T20:00:00Z"),
        }),
      ),
    ).toBe(undefined);
  });
});

describe("予定日までにできた回数", () => {
  const kind = "cleaningOnTimeCount";

  /** 文と、塗りの数・枠の数・補足 */
  const read = (...targets: HighlightCleaningTarget[]) => {
    const highlight = find(kind, ...targets);
    const chart = highlight?.chart;
    return (
      highlight && [
        highlight.text,
        chart?.type === "count"
          ? [chart.filledCount, chart.outlinedCount, chart.note]
          : null,
      ]
    );
  };

  it("前の掃除から求めた予定日までの回数と、過ぎてからの回数を、対象を合わせて数える", () => {
    expect(
      find(
        kind,
        cleaned("猫砂", datesUntil("2026-12-20", [3, 3, 3, 3, 4, 3, 2])),
        cleaned("給水器", datesUntil("2026-12-21", [7, 7, 7]), {
          frequencyValue: 7,
        }),
      ),
    ).toEqual({
      kind,
      group: "habit",
      recordTypes: ["cleaning"],
      recordedAt: new Date("2026-12-21T20:00:00Z"),
      text: "この30日は、10回のうち9回が予定日までにできました。",
      chart: {
        type: "count",
        filledCount: 9,
        outlinedCount: 1,
        note: "塗りは予定日まで 9回、枠は過ぎてから 1回",
      },
    });
  });

  it("すべて予定日までにできたら、すべてと書く", () => {
    expect(
      read(cleaned("猫砂", datesUntil("2026-12-20", [3, 3, 3, 3, 3]))),
    ).toEqual([
      "この30日は、5回すべて予定日までにできました。",
      [5, 0, "予定日まで 5回"],
    ]);
  });

  it("5 回に満たなければ出さず、はじめての掃除と、同じ日の 2 回目は数えない", () => {
    const dates = datesUntil("2026-12-20", [3, 3, 3, 3]);

    expect(read(cleaned("猫砂", dates))).toBe(undefined);
    expect(read(cleaned("猫砂", [...dates, "2026-12-20"]))).toBe(undefined);
  });

  it("きょうまでの 30 日の掃除だけを数え、その前の掃除からは予定日だけを求める", () => {
    // 11 月 22 日は 31 日前。次の 11 月 23 日の掃除は、この日から求めた予定日までにできている
    expect(
      read(
        cleaned("猫砂", [
          "2026-11-10",
          "2026-11-22",
          "2026-11-23",
          "2026-11-26",
          "2026-11-29",
          "2026-12-02",
          TODAY,
        ]),
      )?.[0],
    ).toBe("この30日は、5回のうち4回が予定日までにできました。");
  });

  it("1 回も予定日までにできていなければ出さない", () => {
    expect(
      read(cleaned("猫砂", datesUntil("2026-12-20", [4, 4, 4, 4, 4]))),
    ).toBe(undefined);
  });

  it("四角が多すぎるときは、文だけにする", () => {
    const daily = (name: string) =>
      cleaned(name, datesUntil(TODAY, Array(22).fill(1)), {
        frequencyValue: 1,
      });

    expect(read(daily("おしっこシート"), daily("食器"))).toEqual([
      "この30日は、44回すべて予定日までにできました。",
      null,
    ]);
  });
});
