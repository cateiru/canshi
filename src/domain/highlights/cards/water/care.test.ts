import { describe, expect, it } from "vitest";
import type { HighlightWaterRecord } from "@/domain/highlights/sources";
import { evaluateHighlightSet } from "@/testing/highlights/evaluateHighlightSet";
import { waterRecord } from "@/testing/highlights/waterRecord";
import { WATER_CARE_HIGHLIGHTS } from "./care";

/** 火曜日 */
const TODAY = "2026-12-22";

/** `daysAgo` 日前の水の記録 */
const water = (daysAgo: number, values: Partial<HighlightWaterRecord>) =>
  waterRecord(TODAY, daysAgo, values);

const evaluate = (records: HighlightWaterRecord[]) =>
  evaluateHighlightSet(WATER_CARE_HIGHLIGHTS, {
    today: TODAY,
    sources: {
      waterRecords: records.toSorted(
        (a, b) => a.occurredAt.getTime() - b.occurredAt.getTime(),
      ),
    },
  });

/** きのうまでの 7 日を並べ、`daysAgo` の日に印を付けたもの */
const markedDays = (...daysAgo: number[]) =>
  [7, 6, 5, 4, 3, 2, 1].map((ago) => ({
    date: `2026-12-${22 - ago}`,
    isMarked: daysAgo.includes(ago),
  }));

describe("見た目の量", () => {
  type Amount = HighlightWaterRecord["subjectiveAmount"];
  /** 7 日前から順に、1 日に 1 回ずつ記録する */
  const evaluateAmounts = (...amounts: Amount[]) =>
    evaluate(
      amounts.map((subjectiveAmount, index) =>
        water(7 - index, { subjectiveAmount }),
      ),
    );

  it("「いつも通り」以外が 3 回になったら、回数を帯にする", () => {
    expect(evaluateAmounts("less", "less", "usual", "usual")).toEqual([]);
    expect(
      evaluateAmounts("less", "usual", "less", null, "usual", "less", "usual"),
    ).toEqual([
      {
        kind: "waterUnusualAmount",
        group: "difference",
        recordTypes: ["water"],
        recordedAt: water(2, {}).occurredAt,
        text: "「少ない」と感じた記録が、この7日で3回ありました。",
        chart: {
          type: "share",
          segments: [
            { label: "少ない", value: 3, valueText: "3回", isEmphasized: true },
            {
              label: "いつも通り",
              value: 3,
              valueText: "3回",
              isEmphasized: false,
            },
          ],
        },
      },
    ]);
  });

  it("「多い」と「少ない」の両方があれば、合わせて数えて並べる。「いつも通り」がなければ、帯に入れない", () => {
    expect(evaluateAmounts("less", "more", "less")).toMatchObject([
      {
        text: "「多い」「少ない」と感じた記録が、この7日で3回ありました。",
        chart: {
          segments: [
            { label: "多い", valueText: "1回", isEmphasized: true },
            { label: "少ない", valueText: "2回", isEmphasized: true },
          ],
        },
      },
    ]);
  });

  it("きのうで終わる 7 日の記録だけを数える", () => {
    const less = (...daysAgo: number[]) =>
      evaluate(daysAgo.map((ago) => water(ago, { subjectiveAmount: "less" })));

    expect(less(7, 4, 1)).toHaveLength(1);
    expect(less(8, 4, 1)).toEqual([]);
    expect(less(7, 4, 0)).toEqual([]);
  });
});

describe("水替え", () => {
  const changed = (...daysAgo: number[]) =>
    evaluate(daysAgo.map((ago) => water(ago, { wasWaterChanged: true })));

  it("7 日すべてで替えていれば「毎日」と伝える", () => {
    expect(changed(7, 6, 5, 4, 3, 2, 1)).toEqual([
      {
        kind: "waterChanged",
        group: "habit",
        recordTypes: ["water"],
        recordedAt: water(1, {}).occurredAt,
        text: "この7日は、毎日水を替えています。",
        chart: {
          type: "weekday",
          days: markedDays(7, 6, 5, 4, 3, 2, 1),
          mark: "check",
        },
      },
    ]);
  });

  it("5 日と 6 日のときは、替えた日の数を伝える。4 日なら出さない", () => {
    expect(changed(7, 6, 5, 4, 3, 1)[0]?.text).toBe(
      "この7日のうち、6日は水を替えています。",
    );
    expect(changed(7, 5, 4, 3, 1)).toMatchObject([
      {
        text: "この7日のうち、5日は水を替えています。",
        chart: { days: markedDays(7, 5, 4, 3, 1) },
      },
    ]);
    expect(changed(7, 5, 3, 1)).toEqual([]);
  });

  it("同じ日に何度替えても 1 日と数え、きょうは数えない", () => {
    expect(changed(7, 5, 3, 1, 1, 1)).toEqual([]);
    expect(changed(7, 5, 3, 1, 0)).toEqual([]);
  });

  it("替えていない記録は数えない", () => {
    expect(
      evaluate([7, 6, 5, 4, 3, 2, 1].map((ago) => water(ago, {}))),
    ).toEqual([]);
  });
});

describe("こぼれた記録", () => {
  const spilled = (daysAgo: number, estimatedIntakeMl: number | null = 120) =>
    water(daysAgo, { hasSpill: true, estimatedIntakeMl });

  it("2 回あれば、こぼれた日に印を付けて伝える", () => {
    expect(evaluate([spilled(6)])).toEqual([]);
    expect(evaluate([spilled(6), water(4, {}), spilled(2)])).toEqual([
      {
        kind: "waterSpill",
        group: "habit",
        recordTypes: ["water"],
        recordedAt: spilled(2).occurredAt,
        text: "こぼれた記録が2回あり、飲んだ量が多めに出ています。",
        chart: { type: "weekday", days: markedDays(6, 2), mark: "fill" },
      },
    ]);
  });

  it("残量のないものも回数に入れるが、すべて残量がなければ、多めには出ないため伝えない", () => {
    expect(evaluate([spilled(6, null), spilled(4), spilled(2)])[0]?.text).toBe(
      "こぼれた記録が3回あり、飲んだ量が多めに出ています。",
    );
    expect(evaluate([spilled(6, null), spilled(2, null)])).toEqual([]);
  });

  it("きのうで終わる 7 日の記録だけを数える", () => {
    expect(evaluate([spilled(7), spilled(1)])).toHaveLength(1);
    expect(evaluate([spilled(8), spilled(1)])).toEqual([]);
    expect(evaluate([spilled(7), spilled(0)])).toEqual([]);
  });
});

it("記録がなければ、何も出さない", () => {
  expect(evaluate([])).toEqual([]);
});
