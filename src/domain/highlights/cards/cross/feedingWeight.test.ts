import { describe, expect, it } from "vitest";
import type { MonthlyAverage } from "@/domain/highlights/sources";
import {
  calorieSources,
  sameCalories,
} from "@/testing/highlights/calorieSources";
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

describe("1 か月の、カロリーと体重の変化", () => {
  const TODAY = "2026-12-22";
  /** 1 か月前と、きのうの体重 */
  const weightsOf = (
    before: number,
    now: number,
  ): [date: string, kilograms: number][] => [
    ["2026-11-22", before],
    ["2026-12-21", now],
  ];
  /** 4 週前の 7 日と、きのうまでの 7 日のカロリー */
  const caloriesOf = (before: number, now: number) => [
    ...sameCalories(1, 7, now),
    ...sameCalories(29, 7, before),
  ];

  const evaluate = (
    calories: Parameters<typeof calorieSources>[1],
    weights: [date: string, kilograms: number][],
    birthDate: string | null = null,
  ) =>
    evaluateHighlightSet(FEEDING_WEIGHT_HIGHLIGHTS, {
      today: TODAY,
      cat: { birthDate },
      sources: {
        ...calorieSources(TODAY, calories),
        weightRecords: weights.map(([date, kilograms]) =>
          weightRecord(date, kilograms),
        ),
      },
    });

  const textOf = (...args: Parameters<typeof evaluate>) =>
    evaluate(...args).map(({ text }) => text);

  const WEIGHT_TEXT = "カロリーはほぼ同じで、体重が0.10kg減りました。";

  it("カロリーと体重を、2 段の折れ線で出す", () => {
    expect(
      evaluate(
        [
          ...caloriesOf(220, 221),
          ...sameCalories(8, 7, 218),
          // 5 日に満たない週は、点を打たない
          ...sameCalories(15, 4, 218),
          ...sameCalories(22, 7, 224),
        ],
        [
          ["2026-10-01", 4.5],
          ["2026-11-22", 4.3],
          ["2026-12-05", 4.26],
          ["2026-12-22", 4.2],
        ],
      ),
    ).toEqual([
      {
        kind: "feedingWeightMonthOneSideChanged",
        group: "difference",
        recordTypes: ["feeding", "weight"],
        recordedAt: new Date("2026-12-22T19:00:00Z"),
        text: WEIGHT_TEXT,
        chart: {
          type: "line",
          lines: [
            {
              title: "カロリー（1日）",
              points: [
                { date: "2026-11-23", value: 220, valueText: "220kcal" },
                { date: "2026-11-30", value: 224, valueText: "224kcal" },
                { date: "2026-12-14", value: 218, valueText: "218kcal" },
                { date: "2026-12-21", value: 221, valueText: "221kcal" },
              ],
              startLabel: "4週前",
              endLabel: "今週",
              band: null,
            },
            {
              title: "体重",
              points: [
                { date: "2026-11-22", value: 4.3, valueText: "4.30" },
                { date: "2026-12-05", value: 4.26, valueText: "4.26" },
                { date: "2026-12-22", value: 4.2, valueText: "4.20" },
              ],
              startLabel: "11月22日",
              endLabel: "きょう",
              band: null,
            },
          ],
        },
      },
    ]);
  });

  it("カロリーは 5%、体重は 2% を境に、片方だけが変わったときに出す", () => {
    const calorieText = "体重はほぼ同じで、カロリーが1日10kcal減りました。";

    expect(textOf(caloriesOf(200, 191), weightsOf(5, 4.9))).toEqual([
      WEIGHT_TEXT,
    ]);
    expect(textOf(caloriesOf(200, 190), weightsOf(5, 4.91))).toEqual([
      calorieText,
    ]);
    // どちらも変わったときと、どちらも変わらないとき
    expect(textOf(caloriesOf(200, 190), weightsOf(5, 4.9))).toEqual([]);
    expect(textOf(caloriesOf(200, 191), weightsOf(5, 4.91))).toEqual([]);
  });

  it("増えたときも伝える", () => {
    expect(textOf(caloriesOf(200, 200), weightsOf(5, 5.1))).toEqual([
      "カロリーはほぼ同じで、体重が0.10kg増えました。",
    ]);
    expect(textOf(caloriesOf(200, 210), weightsOf(5, 5))).toEqual([
      "体重はほぼ同じで、カロリーが1日10kcal増えました。",
    ]);
  });

  it("4 週前と今週の両方に、5 日以上の記録があるときだけ出す", () => {
    const weights = weightsOf(5, 4.9);
    const now = sameCalories(1, 5, 200);
    const before = sameCalories(29, 5, 200);

    expect(textOf([...now, ...before], weights)).toEqual([WEIGHT_TEXT]);
    expect(textOf([...now.slice(1), ...before], weights)).toEqual([]);
    expect(textOf([...now, ...before.slice(1)], weights)).toEqual([]);
    // 途中のきょうは使わない
    expect(textOf([[0, 200], ...now.slice(1), ...before], weights)).toEqual([]);
  });

  it("14 日以内の測定と、1 か月前の前後 14 日の測定の間が、14 日以上あるときだけ出す", () => {
    const texts = (before: string, now: string) =>
      textOf(caloriesOf(200, 200), [
        [before, 5],
        [now, 4.9],
      ]);

    expect(texts("2026-11-08", "2026-12-08")).toEqual([WEIGHT_TEXT]);
    expect(texts("2026-11-07", "2026-12-08")).toEqual([]);
    expect(texts("2026-11-08", "2026-12-07")).toEqual([]);
    expect(texts("2026-12-06", "2026-12-20")).toEqual([WEIGHT_TEXT]);
    expect(texts("2026-12-06", "2026-12-19")).toEqual([]);
    // 1 回の測定だけで、「ほぼ同じ」とは言わない
    expect(textOf(caloriesOf(200, 100), [["2026-12-06", 5]])).toEqual([]);
  });

  it("1 歳になる前の体重から増えたときは出さない。減ったときと、カロリーの変化は伝える", () => {
    const birthDate = "2025-11-23";

    expect(textOf(caloriesOf(200, 200), weightsOf(4, 4.4), birthDate)).toEqual(
      [],
    );
    expect(
      textOf(caloriesOf(200, 200), weightsOf(4, 4.4), "2025-11-22"),
    ).toHaveLength(1);
    expect(
      textOf(caloriesOf(200, 200), weightsOf(4, 3.8), birthDate),
    ).toHaveLength(1);
    expect(
      textOf(caloriesOf(200, 240), weightsOf(4, 4.01), birthDate),
    ).toHaveLength(1);
  });

  it("0kcal からの変化は、割合にできないため出さない", () => {
    expect(textOf(caloriesOf(0, 200), weightsOf(5, 4.9))).toEqual([]);
  });
});
