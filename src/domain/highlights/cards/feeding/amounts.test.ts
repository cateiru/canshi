import { describe, expect, it } from "vitest";
import type { HighlightFeedingItem } from "@/domain/highlights/sources";
import { evaluateHighlightSet } from "@/testing/highlights/evaluateHighlightSet";
import {
  feedingItem,
  feedingRecord,
  UNKNOWN_FEEDING_ITEM,
} from "@/testing/highlights/feedingRecord";
import { FEEDING_AMOUNT_HIGHLIGHTS } from "./amounts";

/** 火曜日 */
const TODAY = "2026-12-22";

/** きのうから 1 日ずつさかのぼって、明細を 1 回ずつ記録する。null の日は記録しない */
const evaluate = (...days: (HighlightFeedingItem[] | null)[]) =>
  evaluateHighlightSet(FEEDING_AMOUNT_HIGHLIGHTS, {
    today: TODAY,
    sources: {
      feedingRecords: days.flatMap((items, index) =>
        items ? [feedingRecord(TODAY, index + 1, items)] : [],
      ),
    },
  });

const textsOf = (...args: Parameters<typeof evaluate>) =>
  evaluate(...args).map(({ text }) => text);

/** 縦棒の値。古い日から並ぶ */
const valuesOf = (...args: Parameters<typeof evaluate>) => {
  const chart = evaluate(...args)[0]?.chart;
  return chart?.type === "column" && chart.columns.map(({ value }) => value);
};

describe("残した量", () => {
  const left = (leftoverAmount: number) => [feedingItem({ leftoverAmount })];

  it("7 日の平均を、曜日ごとの縦棒で出す", () => {
    expect(evaluate(...[1, 5, 6, 4, 2, 0, 3].map(left))).toEqual([
      {
        kind: "feedingLeftover",
        group: "habit",
        recordTypes: ["feeding"],
        recordedAt: new Date("2026-12-21T19:00:00Z"),
        text: "残した量は、1日平均3gです。",
        chart: {
          type: "column",
          columns: [
            ["火", 3],
            ["水", 0],
            ["木", 2],
            ["金", 4],
            ["土", 6],
            ["日", 5],
            ["月", 1],
          ].map(([label, value]) => ({
            label,
            value,
            valueText: `${value}`,
            isEmphasized: label === "月",
          })),
          average: 3,
          note: null,
        },
      },
    ]);
  });

  it("残した日が 5 日以上あるときだけ出す", () => {
    expect(textsOf(...[7, 7, 7, 7, 7, 0, 0].map(left))).toEqual([
      "残した量は、1日平均5gです。",
    ]);
    // 1 日の平均が大きくても、ふだんから残しているとは言わない
    expect(textsOf(...[70, 70, 70, 70, 0, 0, 0].map(left))).toEqual([]);
  });

  it("平均が 1g に満たなければ出さない", () => {
    const little = (grams: number) =>
      textsOf(...Array.from({ length: 7 }, () => left(grams)));

    expect(little(0.4)).toEqual([]);
    expect(little(0.5)).toEqual(["残した量は、1日平均1gです。"]);
  });

  it("量のわからない記録がある日は、平均に入れず、グラフにも描かない", () => {
    const unknown = [...left(100), UNKNOWN_FEEDING_ITEM];
    const days = [left(4), unknown, left(4), left(4), left(4), left(4)];

    expect(textsOf(...days)).toEqual(["残した量は、1日平均4gです。"]);
    expect(valuesOf(...days, null)).toEqual([null, 4, 4, 4, 4, null, 4]);
    expect(textsOf(...days.slice(0, -1))).toEqual([]);
  });

  it("残した ml は足さない", () => {
    const milk = feedingItem({ amountUnit: "ml", leftoverAmount: 30 });

    expect(
      textsOf(...Array.from({ length: 7 }, () => [...left(2), milk])),
    ).toContain("残した量は、1日平均2gです。");
    expect(
      textsOf(...Array.from({ length: 7 }, () => [milk])).filter((text) =>
        text.includes("残した量"),
      ),
    ).toEqual([]);
  });
});

describe("飲んだ量", () => {
  const milk = (estimatedIntakeG: number) => [
    feedingItem(),
    feedingItem({ amountUnit: "ml", estimatedIntakeG }),
  ];
  const TEXT = "スープやミルクを、1日平均40ml飲んでいます。";

  it("ml の商品だけを足して、7 日の平均を出す", () => {
    expect(evaluate(...[35, 45, 38, 42, 45, 36, 39].map(milk))).toMatchObject([
      {
        kind: "feedingDrink",
        group: "habit",
        text: TEXT,
        chart: {
          type: "column",
          columns: [39, 36, 45, 42, 38, 45, 35].map((value) => ({ value })),
          average: 40,
          note: null,
        },
      },
    ]);
  });

  it("5 日以上飲んでいるときだけ出し、飲まなかった日は 0ml として数える", () => {
    const dryOnly = [feedingItem()];
    const days = [...Array.from({ length: 5 }, () => milk(56)), dryOnly];

    expect(textsOf(...days, dryOnly)).toEqual([TEXT]);
    expect(valuesOf(...days, null)).toEqual([null, 0, 56, 56, 56, 56, 56]);
    expect(textsOf(...days.slice(1), dryOnly)).toEqual([]);
  });

  it("すべて残した日は、飲んだ日に数えない", () => {
    expect(textsOf(...[56, 56, 56, 56, 56, 0, 0].map(milk))).toEqual([TEXT]);
    expect(textsOf(...[70, 70, 70, 70, 0, 0, 0].map(milk))).toEqual([]);
    expect(textsOf(...[0, 0, 0, 0, 0, 0, 0].map(milk))).toEqual([]);
  });
});

it("記録がなければ、何も出さない", () => {
  expect(evaluate()).toEqual([]);
});
