import { expect, it } from "vitest";
import { evaluateHighlightSet } from "@/testing/highlights/evaluateHighlightSet";
import { weightRecord } from "@/testing/highlights/weightRecord";
import { WEIGHT_STABLE_HIGHLIGHTS } from "./stableRange";

const TODAY = "2026-12-22";

/** 古い順に渡した記録の、「この3ヶ月は」のカード。出ていなければ undefined */
const evaluate = (
  ...records: [date: string, weightKg: number, time?: string][]
) =>
  evaluateHighlightSet(WEIGHT_STABLE_HIGHLIGHTS, {
    today: TODAY,
    sources: { weightRecords: records.map((args) => weightRecord(...args)) },
  })[0];

it("3 か月の体重が収まる幅を、0.1kg 刻みで外側に丸めて出す", () => {
  const highlight = evaluate(
    ["2026-09-21", 5],
    ["2026-10-10", 4.12],
    ["2026-11-15", 4.17],
    ["2026-12-20", 4.2],
  );

  expect(highlight).toEqual({
    kind: "weightStableRange",
    group: "habit",
    recordTypes: ["weight"],
    recordedAt: new Date("2026-12-20T19:00:00Z"),
    text: "この3ヶ月は、4.1〜4.2kgのあいだです。",
    chart: {
      type: "line",
      lines: [
        {
          title: null,
          points: [
            { date: "2026-10-10", value: 4.12, valueText: "4.12" },
            { date: "2026-11-15", value: 4.17, valueText: "4.17" },
            { date: "2026-12-20", value: 4.2, valueText: "4.20" },
          ],
          startLabel: "10月",
          endLabel: "12月",
          band: { min: 4.1, max: 4.2 },
        },
      ],
    },
  });
});

it.each([
  [4.12, "この3ヶ月は、4.0〜4.2kgのあいだです。"],
  [4.13, undefined],
])(
  "いちばん軽い 4.00kg からの幅が 3%% 以内なら出す（%skg）",
  (weightKg, text) => {
    expect(
      evaluate(["2026-10-10", 4], ["2026-11-15", weightKg], [TODAY, 4.05])
        ?.text,
    ).toBe(text);
  },
);

it("すべて同じ体重なら、幅ではなく体重を伝える", () => {
  const highlight = evaluate(
    ["2026-10-10", 4.2],
    ["2026-11-15", 4.2],
    [TODAY, 4.2],
  );

  expect(highlight?.text).toBe("この3ヶ月は、4.20kgのままです。");
  expect(highlight?.chart).toMatchObject({ lines: [{ band: null }] });
});

it("同じ日に量り直す前の記録も、幅に入れる", () => {
  expect(
    evaluate(
      ["2026-10-10", 4.1],
      ["2026-11-15", 4.5, "08:00"],
      ["2026-11-15", 4.1],
      [TODAY, 4.15],
    ),
  ).toBe(undefined);
});

it("はじめの 1 か月と終わりの 1 か月の両方を含む、3 日以上の記録があるときだけ出す", () => {
  expect(evaluate(["2026-10-10", 4.1], [TODAY, 4.15])).toBe(undefined);
  expect(
    evaluate(["2026-10-23", 4.1], ["2026-11-15", 4.1], [TODAY, 4.15]),
  ).toBe(undefined);
  expect(
    evaluate(["2026-10-22", 4.1], ["2026-11-15", 4.1], [TODAY, 4.15]),
  ).not.toBe(undefined);
  expect(
    evaluate(["2026-10-10", 4.1], ["2026-11-01", 4.1], ["2026-11-21", 4.15]),
  ).toBe(undefined);
  expect(
    evaluate(["2026-10-10", 4.1], ["2026-11-01", 4.1], ["2026-11-22", 4.15]),
  ).not.toBe(undefined);
});
