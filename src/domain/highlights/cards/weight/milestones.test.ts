import { describe, expect, it } from "vitest";
import type { Cat } from "@/db/schema";
import { evaluateHighlightSet } from "@/testing/highlights/evaluateHighlightSet";
import { weightRecord } from "@/testing/highlights/weightRecord";
import { WEIGHT_MILESTONE_HIGHLIGHTS } from "./milestones";

const DISABLED = { isEnabled: false, days: 14 };

describe("お迎えからの成長", () => {
  const KITTEN = { birthDate: "2026-04-01", adoptedAt: "2026-06-01" };

  /** 古い順に渡した記録のカード。出ていなければ undefined */
  const evaluate = (
    records: [date: string, weightKg: number][],
    today = "2026-12-22",
    cat: Partial<Cat> = {},
  ) =>
    evaluateHighlightSet(WEIGHT_MILESTONE_HIGHLIGHTS, {
      today,
      cat: { ...KITTEN, ...cat },
      sources: { weightRecords: records.map((args) => weightRecord(...args)) },
      settings: { weightMeasurement: DISABLED },
    })[0];

  it("お迎えのときから今までを、折れ線にする", () => {
    expect(
      evaluate([
        ["2026-05-31", 1.3],
        ["2026-06-03", 1.4],
        ["2026-09-01", 3],
        ["2026-12-20", 4.2],
      ]),
    ).toEqual({
      kind: "weightGrowthSinceAdoption",
      group: "milestone",
      recordTypes: ["weight"],
      recordedAt: new Date("2026-12-20T19:00:00Z"),
      text: "お迎えのときから、3倍の体重になりました。",
      chart: {
        type: "line",
        lines: [
          {
            title: null,
            points: [
              { date: "2026-06-03", value: 1.4, valueText: "1.40" },
              { date: "2026-09-01", value: 3, valueText: "3.00" },
              { date: "2026-12-20", value: 4.2, valueText: "4.20" },
            ],
            startLabel: "お迎え",
            endLabel: "いま",
            band: null,
          },
        ],
      },
    });
  });

  it.each([
    [2.79, undefined],
    [2.8, "お迎えのときから、2倍の体重になりました。"],
    [4.19, "お迎えのときから、2.9倍の体重になりました。"],
  ])(
    "1.40kg の 2 倍から、小数第 1 位に切り捨てて出す（%skg）",
    (weightKg, text) => {
      expect(
        evaluate([
          ["2026-06-01", 1.4],
          ["2026-12-20", weightKg],
        ])?.text,
      ).toBe(text);
    },
  );

  it("お迎えから 30 日以内の記録がなければ出さない", () => {
    const evaluateFrom = (date: string) =>
      evaluate([
        [date, 1.4],
        ["2026-12-20", 4.2],
      ]);

    expect(evaluateFrom("2026-05-31")).toBe(undefined);
    expect(evaluateFrom("2026-07-01")).not.toBe(undefined);
    expect(evaluateFrom("2026-07-02")).toBe(undefined);
  });

  it("1 歳になるまで出す。生年月日・お迎え日がなければ出さない", () => {
    const records: [string, number][] = [
      ["2026-06-01", 1.4],
      ["2027-03-20", 4.2],
    ];

    expect(evaluate(records, "2027-03-31")).not.toBe(undefined);
    expect(evaluate(records, "2027-04-01")).toBe(undefined);
    for (const cat of [{ birthDate: null }, { adoptedAt: null }]) {
      expect(evaluate(records, "2027-03-31", cat)).toBe(undefined);
    }
  });

  it("2 か月以上測っていなければ出さない", () => {
    const evaluateUntil = (date: string) =>
      evaluate([
        ["2026-06-01", 1.4],
        [date, 4.2],
      ]);

    expect(evaluateUntil("2026-10-21")).toBe(undefined);
    expect(evaluateUntil("2026-10-22")).not.toBe(undefined);
  });
});

describe("前回の測定からの日数", () => {
  const evaluate = (today: string, weightMeasurement = DISABLED) =>
    evaluateHighlightSet(WEIGHT_MILESTONE_HIGHLIGHTS, {
      today,
      sources: {
        weightRecords: [
          weightRecord("2026-11-01", 4.1),
          weightRecord("2026-11-20", 4.2),
        ],
      },
      settings: { weightMeasurement },
    });
  const enabled = (days: number) => ({ isEnabled: true, days });

  it("「体重測定のお願い」の期間がたった日から、文だけで出す", () => {
    expect(evaluate("2026-12-19", enabled(30))).toEqual([]);
    expect(evaluate("2026-12-20", enabled(30))).toMatchObject([
      { text: "前回の測定から、30日たちました。" },
    ]);
    expect(evaluate("2026-12-22", enabled(30))).toEqual([
      {
        kind: "weightMeasurementElapsed",
        group: "milestone",
        recordTypes: ["weight"],
        recordedAt: new Date("2026-11-20T19:00:00Z"),
        text: "前回の測定から、32日たちました。",
        chart: null,
      },
    ]);
  });

  it("「体重測定のお願い」をオフにしていれば出さない", () => {
    expect(evaluate("2026-12-22")).toEqual([]);
  });
});
