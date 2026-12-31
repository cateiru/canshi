import { expect, it } from "vitest";
import { evaluateHighlightSet } from "@/testing/highlights/evaluateHighlightSet";
import { weightRecord } from "@/testing/highlights/weightRecord";
import { WATER_WEIGHT_HIGHLIGHTS } from "./waterWeight";

/*
 * 月の選び方と、体重の選び方は、カロリーと同じ計算（`perKilogramContent`）を使い、`feedingWeight.test.ts` で確かめている
 */

it("1 日に飲んだ量の月ごとの平均を、体重で割って伝える", () => {
  const evaluate = (dayCount: number) =>
    evaluateHighlightSet(WATER_WEIGHT_HIGHLIGHTS, {
      today: "2026-12-22",
      sources: {
        waterMonths: [
          {
            month: "2026-12",
            average: 96.6,
            dayCount,
            latestAt: new Date("2026-12-20T19:00:00Z"),
          },
        ],
        weightRecords: [weightRecord("2026-12-21", 4.2)],
      },
    });

  expect(evaluate(4)).toEqual([]);
  const highlights = evaluate(5);
  expect(highlights).toMatchObject([
    {
      kind: "waterWeightIntakePerKilogram",
      group: "habit",
      recordTypes: ["water", "weight"],
      recordedAt: new Date("2026-12-21T19:00:00Z"),
      text: "体重1kgあたり、1日23ml飲んでいます。",
    },
  ]);
  const chart = highlights[0].chart;
  expect(chart?.type === "column" && chart.columns.at(-1)).toMatchObject({
    label: "12月",
    valueText: "23ml",
    isEmphasized: true,
  });
});
