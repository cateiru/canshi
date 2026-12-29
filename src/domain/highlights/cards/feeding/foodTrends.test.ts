import { describe, expect, it } from "vitest";
import type {
  HighlightFeedingItem,
  HighlightFeedingRecord,
} from "@/domain/highlights/sources";
import { evaluateHighlightSet } from "@/testing/highlights/evaluateHighlightSet";
import {
  feedingItem,
  feedingRecord,
  UNKNOWN_FEEDING_ITEM,
} from "@/testing/highlights/feedingRecord";
import { FEEDING_FOOD_TREND_HIGHLIGHTS } from "./foodTrends";

const TODAY = "2026-12-22";

const feeding = (daysAgo: number, ...items: HighlightFeedingItem[]) =>
  feedingRecord(TODAY, daysAgo, items);

const dry = (estimatedKcal: number) => feedingItem({ estimatedKcal });
const wet = (estimatedKcal: number) =>
  feedingItem({
    estimatedKcal,
    foodProductName: "ウェットフード まぐろ味",
    textureType: "wet",
  });
const soup = (estimatedKcal: number) =>
  feedingItem({
    estimatedKcal,
    foodProductName: "スープ ささみ味",
    textureType: "soup",
    nutritionType: "general",
  });

/** 指定した種類のカード。出ていなければ undefined */
const find = (kind: string, records: HighlightFeedingRecord[]) =>
  evaluateHighlightSet(FEEDING_FOOD_TREND_HIGHLIGHTS, {
    today: TODAY,
    sources: { feedingRecords: records },
  }).find((highlight) => highlight.kind === kind);

it("記録がない・1 種類の商品だけなら、何も出さない", () => {
  const evaluate = (feedingRecords: HighlightFeedingRecord[]) =>
    evaluateHighlightSet(FEEDING_FOOD_TREND_HIGHLIGHTS, {
      today: TODAY,
      sources: { feedingRecords },
    });

  expect(evaluate([])).toEqual([]);
  expect(evaluate([feeding(1, dry(200)), feeding(2, dry(200))])).toEqual([]);
});

describe("種類の割合", () => {
  const kind = "feedingTextureShare";

  it("いちばん多い種類を文にし、割合を大きい順に並べる", () => {
    expect(
      find(kind, [feeding(1, wet(16), dry(100)), feeding(2, soup(6), dry(98))]),
    ).toEqual({
      kind,
      group: "habit",
      recordTypes: ["feeding"],
      recordedAt: new Date("2026-12-21T19:00:00Z"),
      text: "カロリーの9割が、ドライフードです。",
      chart: {
        type: "share",
        segments: [
          { label: "ドライ", value: 198, valueText: "90%", isEmphasized: true },
          {
            label: "ウェット",
            value: 16,
            valueText: "7%",
            isEmphasized: false,
          },
          { label: "スープ", value: 6, valueText: "3%", isEmphasized: false },
        ],
      },
    });
  });

  it.each([
    [94, "カロリーの9割が、ドライフードです。"],
    [95, "カロリーのほとんどが、ドライフードです。"],
    [55, "カロリーの6割が、ドライフードです。"],
    [54, "カロリーの5割が、ドライフードです。"],
    [45, "カロリーの6割が、ウェットフードです。"],
  ])("ドライが %d%% なら「%s」", (percent, text) => {
    expect(
      find(kind, [feeding(1, dry(percent), wet(100 - percent))])?.text,
    ).toBe(text);
  });

  it("0% になる種類は数えない", () => {
    expect(find(kind, [feeding(1, dry(994), wet(6))])).toBeDefined();
    expect(find(kind, [feeding(1, dry(995), wet(5))])).toBe(undefined);
    expect(find(kind, [feeding(1, dry(0), wet(0))])).toBe(undefined);
  });

  it("きのうまでの 30 日を数え、途中のきょうは数えない", () => {
    expect(
      find(kind, [feeding(1, dry(100)), feeding(30, wet(50))]),
    ).toBeDefined();
    expect(find(kind, [feeding(1, dry(100)), feeding(31, wet(50))])).toBe(
      undefined,
    );
    expect(find(kind, [feeding(1, dry(100)), feeding(0, wet(50))])).toBe(
      undefined,
    );
  });

  it("量のわからない記録がある日は、わかる記録も数えない", () => {
    const records = [
      feeding(1, dry(80), wet(20)),
      feeding(2, wet(900)),
      feeding(2, UNKNOWN_FEEDING_ITEM),
    ];

    expect(find(kind, records)?.text).toBe(
      "カロリーの8割が、ドライフードです。",
    );
    expect(find(kind, records.slice(1))).toBe(undefined);
  });
});

it("総合栄養食と一般食のどちらもあれば、割合を出す", () => {
  const kind = "feedingNutritionShare";

  expect(find(kind, [feeding(1, dry(73), wet(20), soup(7))])).toMatchObject({
    group: "habit",
    text: "カロリーの9割が、総合栄養食です。",
    chart: {
      type: "share",
      segments: [
        { label: "総合栄養食", valueText: "93%", isEmphasized: true },
        { label: "一般食", valueText: "7%", isEmphasized: false },
      ],
    },
  });
  expect(find(kind, [feeding(1, dry(73), wet(20))])).toBe(undefined);
});

describe("カロリーがいちばん多い商品", () => {
  const kind = "feedingTopCalorieProduct";

  it("1 日の平均の多い順に、3 つまで並べる", () => {
    const snack = feedingItem({ estimatedKcal: 4, foodProductName: "おやつ" });

    expect(
      find(kind, [
        feeding(1, dry(200), wet(32)),
        feeding(2, dry(196), soup(12), snack),
        // 記録のない日は、日数に入れない
      ]),
    ).toEqual({
      kind,
      group: "habit",
      recordTypes: ["feeding"],
      recordedAt: new Date("2026-12-21T19:00:00Z"),
      text: "カロリーがいちばん多いのは「ドライフード チキン味」です。",
      chart: {
        type: "ranking",
        items: [
          ["ドライフード チキン味", 198],
          ["ウェットフード まぐろ味", 16],
          ["スープ ささみ味", 6],
        ].map(([label, value], index) => ({
          label,
          value,
          valueText: `${value}kcal`,
          isEmphasized: index === 0,
        })),
      },
    });
  });

  it("同じ名前の商品は 1 つにまとめる", () => {
    const renewed = { ...dry(60), textureType: "wet" as const };

    expect(
      find(kind, [feeding(1, dry(60), renewed, wet(100))])?.chart,
    ).toMatchObject({
      items: [
        { label: "ドライフード チキン味", valueText: "120kcal" },
        { label: "ウェットフード まぐろ味", valueText: "100kcal" },
      ],
    });
  });

  it("1 位が 1 つに決まらない・ほかの商品が 0kcal になるときは出さない", () => {
    expect(find(kind, [feeding(1, dry(100.4), wet(99.6))])).toBe(undefined);
    expect(find(kind, [feeding(1, dry(100.5), wet(99.6))])).toBeDefined();
    expect(find(kind, [feeding(1, dry(100), wet(0.4))])).toBe(undefined);
  });

  it("30 日分を足しても、丸める境目がずれない", () => {
    const days = Array.from({ length: 30 }, (_, index) =>
      feeding(index + 1, dry(100.5), wet(99.6)),
    );

    expect(find(kind, days)?.chart).toMatchObject({
      items: [{ valueText: "101kcal" }, { valueText: "100kcal" }],
    });
  });
});

describe("よく食べている商品", () => {
  const kind = "feedingMostEatenProduct";
  /** 回数はドライが多く、カロリーはウェットが多い */
  const records = [
    feeding(1, dry(10)),
    feeding(1, dry(10), dry(10), wet(300)),
    feeding(2, dry(10)),
  ];

  it("食べた回数の多い順に並べ、1 回に同じ商品が 2 つあっても 1 回と数える", () => {
    expect(find(kind, records)).toMatchObject({
      group: "habit",
      text: "よく食べているのは「ドライフード チキン味」です。",
      chart: {
        type: "ranking",
        items: [
          { label: "ドライフード チキン味", value: 3, valueText: "3回" },
          { label: "ウェットフード まぐろ味", value: 1, valueText: "1回" },
        ],
      },
    });
  });

  it("カロリーがいちばん多い商品と同じなら、カロリーのカードだけを出す", () => {
    const same = [feeding(1, dry(100)), feeding(1, dry(100), wet(50))];

    expect(find(kind, same)).toBe(undefined);
    expect(find("feedingTopCalorieProduct", same)).toBeDefined();
  });

  it("量のわからない記録も数え、カロリーを比べられなければ、回数だけを出す", () => {
    const unknownWet = {
      ...UNKNOWN_FEEDING_ITEM,
      foodProductName: "ウェットフード まぐろ味",
    };
    const unknown = [feeding(1, unknownWet), feeding(1, unknownWet, dry(100))];

    expect(find(kind, unknown)?.text).toBe(
      "よく食べているのは「ウェットフード まぐろ味」です。",
    );
    expect(find("feedingTopCalorieProduct", unknown)).toBe(undefined);
  });

  it("すべて残した商品は、食べた回数に数えない", () => {
    const leftDry = { ...dry(0), estimatedIntakeG: 0, leftoverAmount: 60 };

    expect(find(kind, [...records, feeding(3, leftDry)])?.chart).toMatchObject({
      items: [{ valueText: "3回" }, { valueText: "1回" }],
    });
    expect(
      find(kind, [
        feeding(1, wet(50)),
        feeding(2, leftDry),
        feeding(3, leftDry),
      ]),
    ).toBe(undefined);
  });

  it("回数が同じなら出さない", () => {
    expect(find(kind, records.slice(1, 2))).toBe(undefined);
  });
});
