import { describe, expect, it } from "vitest";
import type { MonthlyAverage } from "@/domain/highlights/sources";
import { evaluateHighlightSet } from "@/testing/highlights/evaluateHighlightSet";
import { weightRecord } from "@/testing/highlights/weightRecord";
import { FEEDING_WEIGHT_HIGHLIGHTS } from "./feedingWeight";

describe("体重 1kg あたりのカロリー", () => {
  /** 月（YYYY-MM）→ 1 日のカロリー */
  type Months = Record<string, number | [kcal: number, dayCount: number]>;
  type Weights = [date: string, kilograms: number][];

  const evaluate = (months: Months, weights: Weights, today = "2026-12-22") =>
    evaluateHighlightSet(FEEDING_WEIGHT_HIGHLIGHTS, {
      today,
      sources: {
        feedingMonths: Object.entries(months).map(
          ([month, value]): MonthlyAverage => {
            const [average, dayCount] =
              typeof value === "number" ? [value, 20] : value;
            return {
              month,
              average,
              dayCount,
              latestAt: new Date(`${month}-21T19:00:00Z`),
            };
          },
        ),
        weightRecords: weights.map(([date, kilograms]) =>
          weightRecord(date, kilograms),
        ),
      },
    });

  /** 縦棒の値の文字。古い月から順に並べる */
  const valuesOf = (...args: Parameters<typeof evaluate>) => {
    const [highlight] = evaluate(...args);
    return highlight?.chart?.type === "column"
      ? highlight.chart.columns.map(({ valueText }) => valueText)
      : null;
  };

  it("月ごとの平均を、月の終わりの体重で割って、6 か月の縦棒に並べる", () => {
    expect(
      evaluate({ "2026-10": 220, "2026-11": 216, "2026-12": 218.4 }, [
        ["2026-10-15", 4.0],
        ["2026-11-05", 4.3],
        // 同じ月に何度も測っていれば、最後のもの
        ["2026-11-20", 4.32],
        ["2026-12-20", 4.2],
      ]),
    ).toEqual([
      {
        kind: "feedingWeightCaloriesPerKilogram",
        group: "habit",
        recordTypes: ["feeding", "weight"],
        recordedAt: new Date("2026-12-21T19:00:00Z"),
        text: "カロリーは、体重1kgあたり1日52kcalです。",
        chart: {
          type: "column",
          columns: [
            ...["7月", "8月", "9月"].map((label) => ({
              label,
              value: null,
              valueText: null,
              isEmphasized: false,
            })),
            {
              label: "10月",
              value: 55,
              valueText: "55kcal",
              isEmphasized: false,
            },
            {
              label: "11月",
              value: 50,
              valueText: "50kcal",
              isEmphasized: false,
            },
            {
              label: "12月",
              value: 52,
              valueText: "52kcal",
              isEmphasized: true,
            },
          ],
          average: null,
          note: null,
        },
      },
    ]);
  });

  it("最後の測定が 30 日以内のときだけ出す", () => {
    expect(evaluate({ "2026-12": 208 }, [["2026-11-21", 4]])).toEqual([]);
    expect(evaluate({ "2026-12": 208 }, [["2026-11-22", 4]])).toHaveLength(1);
    expect(evaluate({ "2026-12": 208 }, [])).toEqual([]);
  });

  it("5 日以上の記録がある月だけを使う", () => {
    expect(evaluate({ "2026-12": [208, 4] }, [["2026-12-20", 4]])).toEqual([]);
    expect(evaluate({ "2026-12": [208, 5] }, [["2026-12-20", 4]])).toHaveLength(
      1,
    );
  });

  it("月の終わりの前 30 日以内に測っていない月は空ける", () => {
    const months = { "2026-10": 200, "2026-11": 200, "2026-12": 200 };

    expect(
      valuesOf(months, [
        ["2026-09-30", 4],
        ["2026-10-31", 5],
        ["2026-12-20", 4],
      ]),
    ).toEqual([null, null, null, "40kcal", "40kcal", "50kcal"]);
    // 11 月 30 日までの 30 日は、10 月 31 日から
    expect(
      valuesOf(months, [
        ["2026-10-30", 5],
        ["2026-12-20", 4],
      ]),
    ).toEqual([null, null, null, "40kcal", null, "50kcal"]);
  });

  it("今月の記録が 5 日に満たないうちは、先月の値を伝える", () => {
    const weights: Weights = [["2026-12-20", 4]];
    const months = { "2026-12": 208, "2027-01": [240, 4] } as Months;

    expect(evaluate(months, weights, "2027-01-05")).toMatchObject([
      { text: "カロリーは、体重1kgあたり1日52kcalです。" },
    ]);
    expect(
      evaluate({ ...months, "2027-01": [240, 5] }, weights, "2027-01-06"),
    ).toMatchObject([{ text: "カロリーは、体重1kgあたり1日60kcalです。" }]);
    // きのうの月までを並べるため、1 日には先月が最後になる
    expect(valuesOf(months, weights, "2027-01-01")?.at(-1)).toBe("52kcal");
    // 先々月までさかのぼらない。縦棒が先月で終わる 1 日も同じ
    const oldWeights: Weights = [
      ["2026-11-20", 4],
      ["2026-12-20", 4],
    ];
    expect(evaluate({ "2026-11": 208 }, oldWeights, "2026-12-31")).toHaveLength(
      1,
    );
    expect(evaluate({ "2026-11": 208 }, oldWeights, "2027-01-01")).toEqual([]);
    expect(evaluate({ "2026-11": 208 }, oldWeights, "2027-01-05")).toEqual([]);
  });

  it("0kcal になるときは出さない", () => {
    expect(evaluate({ "2026-12": 1.9 }, [["2026-12-20", 4]])).toEqual([]);
  });
});
