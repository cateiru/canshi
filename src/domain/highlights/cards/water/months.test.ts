import { expect, it } from "vitest";
import { evaluateHighlightSet } from "@/testing/highlights/evaluateHighlightSet";
import { WATER_MONTH_HIGHLIGHTS } from "./months";

/*
 * 記録のある月の数え方と、いちばん多い月の決め方は、ごはんと同じ計算（`topMonthContent`）を使い、
 * `cards/feeding/months.test.ts` で確かめている
 */

/** 2026 年の月 → 1 日に飲んだ量の平均（ml） */
const evaluate = (months: Record<string, number>) =>
  evaluateHighlightSet(WATER_MONTH_HIGHLIGHTS, {
    today: "2026-12-22",
    sources: {
      waterMonths: Object.entries(months).map(([month, average]) => ({
        month: `2026-${month}`,
        average,
        dayCount: 20,
        latestAt: new Date(`2026-${month}-20T19:00:00Z`),
      })),
    },
  });

const HALF_YEAR = { "06": 98, "07": 110, "08": 123.6, "09": 112, "10": 101 };

it("6 か月以上の記録があれば、いちばん多かった月を伝える", () => {
  expect(evaluate(HALF_YEAR)).toEqual([]);

  const highlights = evaluate({ ...HALF_YEAR, "11": 95 });
  expect(highlights).toMatchObject([
    {
      kind: "waterTopMonth",
      group: "habit",
      recordTypes: ["water"],
      recordedAt: new Date("2026-11-20T19:00:00Z"),
      text: "この1年は、8月がいちばん多めでした。",
      chart: { type: "column", average: null, note: null },
    },
  ]);
  const chart = highlights[0].chart;
  const columns = chart?.type === "column" ? chart.columns : [];
  expect(columns).toHaveLength(12);
  expect(columns.filter(({ isEmphasized }) => isEmphasized)).toEqual([
    { label: "8月", value: 123.6, valueText: "124ml", isEmphasized: true },
  ]);
});
