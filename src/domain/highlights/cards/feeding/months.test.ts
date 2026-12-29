import { expect, it } from "vitest";
import { evaluateHighlightSet } from "@/testing/highlights/evaluateHighlightSet";
import { FEEDING_MONTH_HIGHLIGHTS } from "./months";

/** 月（YYYY-MM）→ 1 日の平均のカロリー。日数を付けないものは、20 日分の記録があるとする */
const evaluate = (
  months: Record<string, number | [averageKcal: number, dayCount: number]>,
  today = "2026-12-22",
) =>
  evaluateHighlightSet(FEEDING_MONTH_HIGHLIGHTS, {
    today,
    sources: {
      feedingMonths: Object.entries(months).map(([month, value]) => {
        const [averageKcal, dayCount] =
          typeof value === "number" ? [value, 20] : value;
        return {
          month,
          averageKcal,
          dayCount,
          latestAt: new Date(`${month}-20T19:00:00Z`),
        };
      }),
    },
  });

const textOf = (...args: Parameters<typeof evaluate>) =>
  evaluate(...args)[0]?.text;

const HALF_YEAR = {
  "2026-07": 220,
  "2026-08": 214.6,
  "2026-09": 241.4,
  "2026-10": 230,
  "2026-11": 225,
  "2026-12": 222,
};
const TEXT = "この1年は、9月のカロリーがいちばん多めでした。";

it("6 か月以上の記録があれば、きのうの月までの 1 年を並べて出す", () => {
  const [highlight, ...others] = evaluate(HALF_YEAR);

  expect(others).toEqual([]);
  expect(highlight).toMatchObject({
    kind: "feedingTopMonth",
    group: "habit",
    recordTypes: ["feeding"],
    recordedAt: new Date("2026-12-20T19:00:00Z"),
    text: TEXT,
    chart: { type: "column", average: null, note: null },
  });
  const columns =
    highlight.chart?.type === "column" ? highlight.chart.columns : [];
  expect(columns.map(({ label, valueText }) => [label, valueText])).toEqual([
    ...[1, 2, 3, 4, 5, 6].map((month) => [`${month}月`, null]),
    ["7月", "220kcal"],
    ["8月", "215kcal"],
    ["9月", "241kcal"],
    ["10月", "230kcal"],
    ["11月", "225kcal"],
    ["12月", "222kcal"],
  ]);
  expect(columns.filter(({ isEmphasized }) => isEmphasized)).toEqual([
    { label: "9月", value: 241.4, valueText: "241kcal", isEmphasized: true },
  ]);
});

it("記録が 5 日に満たない月は数えない", () => {
  expect(textOf({ ...HALF_YEAR, "2026-07": [220, 5] })).toBe(TEXT);
  expect(textOf({ ...HALF_YEAR, "2026-07": [220, 4] })).toBe(undefined);
  // 数日だけ多かった月を、いちばん多いとは言わない
  expect(textOf({ ...HALF_YEAR, "2026-06": [300, 4] })).toBe(TEXT);
});

it("いちばん多い月が、表示する整数で 2 つ以上あれば出さない", () => {
  expect(textOf({ ...HALF_YEAR, "2026-10": 240.4 })).toBe(TEXT);
  expect(textOf({ ...HALF_YEAR, "2026-10": 240.5 })).toBe(undefined);
});

it("月のはじめの日は、まだきょうの記録しかない今月を数えず、前の月までの 1 年を並べる", () => {
  const labelsOf = (today: string) => {
    const { chart } = evaluate({ ...HALF_YEAR, "2026-06": 210 }, today)[0];
    return chart?.type === "column" && chart.columns.map(({ label }) => label);
  };

  expect(labelsOf("2027-01-01")).toEqual(
    Array.from({ length: 12 }, (_, index) => `${index + 1}月`),
  );
  expect(labelsOf("2027-01-02")).toEqual([
    ...Array.from({ length: 11 }, (_, index) => `${index + 2}月`),
    "1月",
  ]);
});

it("記録がなければ、何も出さない", () => {
  expect(evaluate({})).toEqual([]);
});
