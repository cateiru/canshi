import { describe, expect, it } from "vitest";
import {
  addDays,
  localDateKey,
  parseDateOnly,
} from "@/domain/notifications/rules/localDate";
import { evaluateHighlightSet } from "@/testing/highlights/evaluateHighlightSet";
import { RECORD_HIGHLIGHTS } from "./records";

const TODAY = "2026-12-22";

/** `last` まで、`count` 日続く日付 */
const daysUntil = (last: string, count: number) =>
  Array.from({ length: count }, (_, index) =>
    localDateKey(addDays(parseDateOnly(last), -index)),
  );

const evaluateStreak = (recordedDates: string[]) =>
  evaluateHighlightSet(RECORD_HIGHLIGHTS, {
    today: TODAY,
    sources: { recordedDates },
  });

/** `last` まで `count` 日続けて記録したときの文。出すものがなければ undefined */
const streakTextOf = (last: string, count: number) =>
  evaluateStreak(daysUntil(last, count))[0]?.text;

const countTextsOf = (previous: number, total: number) =>
  evaluateHighlightSet(RECORD_HIGHLIGHTS, {
    today: TODAY,
    cat: { name: "こむぎ" },
    sources: { recordCounts: { previous, total } },
  }).map(({ text }) => text);

it("記録がなければ、何も出さない", () => {
  expect(evaluateHighlightSet(RECORD_HIGHLIGHTS, { today: TODAY })).toEqual([]);
});

it("メモリーへ移した猫には出さない", () => {
  expect(
    evaluateHighlightSet(RECORD_HIGHLIGHTS, {
      today: TODAY,
      cat: { memorialDate: "2026-12-01" },
      sources: {
        recordedDates: daysUntil(TODAY, 30),
        recordCounts: { previous: 99, total: 100 },
      },
    }),
  ).toEqual([]);
});

describe("記録の続き", () => {
  it("続いた日数を、日ごとの帯と一緒に伝える", () => {
    // 順番は問わない
    expect(evaluateStreak(daysUntil(TODAY, 30).toReversed())).toEqual([
      {
        kind: "recordStreak",
        group: "milestone",
        recordTypes: ["recordStreak"],
        recordedAt: new Date("2026-12-22T00:00:00Z"),
        text: "30日続けて、記録しています。",
        chart: {
          type: "day",
          days: daysUntil(TODAY, 30)
            .toReversed()
            .map((date) => ({ date, isMarked: true })),
          startLabel: "11月23日",
          endLabel: "きょう",
          markedLabel: null,
        },
      },
    ]);
  });

  it.each([7, 30, 100, 365])(
    "%i 日に達した日から、7 日間だけ出す",
    (milestone) => {
      expect(streakTextOf(TODAY, milestone - 1)).toBe(undefined);
      expect(streakTextOf(TODAY, milestone)).toBe(
        `${milestone}日続けて、記録しています。`,
      );
      expect(streakTextOf(TODAY, milestone + 6)).toBe(
        `${milestone + 6}日続けて、記録しています。`,
      );
      expect(streakTextOf(TODAY, milestone + 7)).toBe(undefined);
    },
  );

  it("きょうの記録がまだなければ、きのうまでの続きを伝える", () => {
    const yesterday = "2026-12-21";
    expect(evaluateStreak(daysUntil(yesterday, 7))).toMatchObject([
      {
        recordedAt: new Date("2026-12-21T00:00:00Z"),
        text: "7日続けて、記録しています。",
        chart: { startLabel: "12月15日", endLabel: "きのう" },
      },
    ]);
    expect(streakTextOf(yesterday, 6)).toBe(undefined);
    // 7 日に達した日から数えて、7 日目と 8 日目
    expect(streakTextOf(yesterday, 12)).toBe("12日続けて、記録しています。");
    expect(streakTextOf(yesterday, 13)).toBe(undefined);
  });

  it("おとといから記録がなければ、続いていない", () => {
    expect(streakTextOf("2026-12-20", 30)).toBe(undefined);
  });

  it("途切れた日より前は数えない", () => {
    expect(
      evaluateStreak([
        ...daysUntil(TODAY, 7),
        // 12 月 15 日だけ、記録がない
        ...daysUntil("2026-12-14", 23),
      ]).map(({ text }) => text),
    ).toEqual(["7日続けて、記録しています。"]);
  });
});

describe("記録の数", () => {
  it("この 7 日間で区切りに達したら、名前と一緒に伝える", () => {
    expect(
      evaluateHighlightSet(RECORD_HIGHLIGHTS, {
        today: TODAY,
        cat: { name: "こむぎ" },
        sources: { recordCounts: { previous: 980, total: 1000 } },
      }),
    ).toEqual([
      {
        kind: "recordCount",
        group: "milestone",
        recordTypes: ["recordCount"],
        recordedAt: new Date("2026-12-22T00:00:00Z"),
        text: "こむぎの記録が、1,000件になりました。",
        chart: null,
      },
    ]);
  });

  it.each([
    [100, "100件"],
    [500, "500件"],
    [1000, "1,000件"],
  ])("%i 件に達した前後だけで出す", (milestone, label) => {
    const text = `こむぎの記録が、${label}になりました。`;
    expect(countTextsOf(milestone - 10, milestone - 1)).toEqual([]);
    expect(countTextsOf(milestone - 1, milestone)).toEqual([text]);
    // 達した後に増えても、区切りの数で伝える
    if (milestone < 1000) {
      expect(countTextsOf(milestone - 1, milestone + 8)).toEqual([text]);
    }
    expect(countTextsOf(milestone, milestone)).toEqual([]);
  });

  it("2 つの区切りを一度に越えたら、大きいほうだけを伝える", () => {
    expect(countTextsOf(0, 600)).toEqual([
      "こむぎの記録が、500件になりました。",
    ]);
  });
});

describe("家族の記録", () => {
  const latestAt = new Date("2026-12-21T19:00:00Z");
  const evaluateFamily = (memberCount: number, recordCount: number) =>
    evaluateHighlightSet(RECORD_HIGHLIGHTS, {
      today: TODAY,
      sources: { familyRecords: { memberCount, recordCount, latestAt } },
    });

  it("2 人以上で付けた記録の数を、人ごとに分けずに伝える", () => {
    expect(evaluateFamily(2, 68)).toEqual([
      {
        kind: "familyRecords",
        group: "habit",
        recordTypes: ["family"],
        recordedAt: latestAt,
        text: "この30日は、家族2人で68件の記録をつけました。",
        chart: null,
      },
    ]);
    expect(evaluateFamily(3, 1234)).toMatchObject([
      { text: "この30日は、家族3人で1,234件の記録をつけました。" },
    ]);
  });

  it("1 人だけで付けているときは出さない", () => {
    expect(evaluateFamily(1, 68)).toEqual([]);
  });
});
