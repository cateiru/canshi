import { describe, expect, it } from "vitest";
import type {
  HighlightFeedingItem,
  HighlightFeedingRecord,
} from "@/domain/highlights/sources";
import { evaluateHighlightSet } from "@/testing/highlights/evaluateHighlightSet";
import { feedingItem, feedingRecord } from "@/testing/highlights/feedingRecord";
import { FEEDING_CALORIE_HIGHLIGHTS } from "./calories";

/** 火曜日 */
const TODAY = "2026-12-22";

const item = (
  estimatedKcal: number | null,
  estimatedIntakeG: number | null = 60,
  amountUnit: HighlightFeedingItem["amountUnit"] = "g",
) => feedingItem({ amountUnit, estimatedIntakeG, estimatedKcal });

/** `daysAgo` 日前の 19 時の記録 */
const feeding = (daysAgo: number, ...items: HighlightFeedingItem[]) =>
  feedingRecord(TODAY, daysAgo, items);

/** きのうで終わる週から順に、7 日とも同じカロリー（と食べた量）を記録する */
const weeks = (...amounts: (number | [kcal: number, grams: number])[]) =>
  amounts.flatMap((amount, weeksAgo) => {
    const [kcal, grams] = typeof amount === "number" ? [amount] : amount;
    return Array.from({ length: 7 }, (_, index) =>
      feeding(weeksAgo * 7 + index + 1, item(kcal, grams)),
    );
  });

const evaluate = (feedingRecords: HighlightFeedingRecord[]) =>
  evaluateHighlightSet(FEEDING_CALORIE_HIGHLIGHTS, {
    today: TODAY,
    sources: { feedingRecords },
  });

/** 指定した種類のカード。出ていなければ undefined */
const find = (kind: string, records: HighlightFeedingRecord[]) =>
  evaluate(records).find((highlight) => highlight.kind === kind);

const WEEK_KINDS = [
  "feedingWeekCaloriesChanged",
  "feedingWeekCaloriesUnchanged",
  "feedingWeekCaloriesOnlyChanged",
];

/** 今週と先週を比べるカードの文 */
const weekTexts = (records: HighlightFeedingRecord[]) =>
  evaluate(records)
    .filter(({ kind }) => WEEK_KINDS.includes(kind))
    .map(({ text }) => text);

it("記録がなければ、何も出さない", () => {
  expect(evaluate([])).toEqual([]);
});

describe("きのうのカロリー", () => {
  const kind = "feedingYesterdayCalories";
  /** きのうが `kcal` で、その前の 7 日が 220kcal ずつ */
  const yesterdayIs = (kcal: number, grams?: number) => [
    feeding(1, item(kcal, grams)),
    ...Array.from({ length: 7 }, (_, index) => feeding(index + 2, item(220))),
  ];

  it("前の 7 日の平均から 25% 以上離れたら、曜日ごとの縦棒で出す", () => {
    expect(find(kind, yesterdayIs(144, 38))).toEqual({
      kind,
      group: "attention",
      recordTypes: ["feeding"],
      recordedAt: new Date("2026-12-21T19:00:00Z"),
      text: "きのうのカロリーは144kcalで、いつもより76kcal少なめでした。",
      chart: {
        type: "column",
        columns: [
          ...["火", "水", "木", "金", "土", "日"].map((label) => ({
            label,
            value: 220,
            valueText: "220",
            isEmphasized: false,
          })),
          { label: "月", value: 144, valueText: "144", isEmphasized: true },
        ],
        average: 220,
        note: "食べた量は38g（いつもは60g）",
      },
    });
  });

  it("境目は 25% で、多いときも出す", () => {
    expect(find(kind, yesterdayIs(166))).toBe(undefined);
    expect(find(kind, yesterdayIs(165))?.text).toBe(
      "きのうのカロリーは165kcalで、いつもより55kcal少なめでした。",
    );
    expect(find(kind, yesterdayIs(274))).toBe(undefined);
    expect(find(kind, yesterdayIs(275))?.text).toBe(
      "きのうのカロリーは275kcalで、いつもより55kcal多めでした。",
    );
  });

  it("前の 7 日のうち、5 日以上の記録があるときだけ出す", () => {
    const records = yesterdayIs(144);

    expect(find(kind, records.slice(0, 6))).toBeDefined();
    expect(find(kind, records.slice(0, 5))).toBe(undefined);
  });

  it("きのうの記録がなければ出さない。途中のきょうは比べない", () => {
    const [, ...before] = yesterdayIs(144);

    expect(find(kind, before)).toBe(undefined);
    expect(find(kind, [feeding(0, item(20)), ...before])).toBe(undefined);
  });

  it("基準量のない記録がある日は、平均に入れず、グラフにも描かない", () => {
    const records = [
      ...yesterdayIs(144),
      // 3 日前に、量のわからない記録を足す
      feeding(3, item(null, null)),
    ];

    expect(find(kind, records)).toMatchObject({
      text: "きのうのカロリーは144kcalで、いつもより76kcal少なめでした。",
      chart: { average: 220 },
    });
    const chart = find(kind, records)?.chart;
    expect(
      chart?.type === "column" && chart.columns.map(({ value }) => value),
    ).toEqual([220, 220, 220, 220, null, 220, 144]);
    // きのうの合計がわからなければ、比べられない
    expect(find(kind, [...records, feeding(1, item(null, null))])).toBe(
      undefined,
    );
  });
});

describe("1 日の平均", () => {
  const kind = "feedingDailyCalories";

  it("先週の記録がなければ、7 日の平均を曜日ごとの縦棒で出す", () => {
    expect(find(kind, weeks([220, 58]))).toEqual({
      kind,
      group: "habit",
      recordTypes: ["feeding"],
      recordedAt: new Date("2026-12-21T19:00:00Z"),
      text: "カロリーは、1日平均220kcalです。",
      chart: {
        type: "column",
        columns: ["火", "水", "木", "金", "土", "日", "月"].map((label) => ({
          label,
          value: 220,
          valueText: "220",
          isEmphasized: label === "月",
        })),
        average: 220,
        note: "食べた量は1日平均58g",
      },
    });
  });

  it("5 日以上の記録があり、先週の記録が 5 日に満たないときだけ出す", () => {
    const records = weeks(220, 220);

    expect(find(kind, records.slice(0, 5))).toBeDefined();
    expect(find(kind, records.slice(0, 4))).toBe(undefined);
    expect(find(kind, records.slice(0, 11))).toBeDefined();
    expect(find(kind, records.slice(0, 12))).toBe(undefined);
  });

  it("きのうの記録がなければ、記録のあるいちばん新しい日を強調する", () => {
    const chart = find(kind, weeks(220).slice(1))?.chart;

    expect(chart?.type === "column" && chart.columns.slice(-2)).toEqual([
      { label: "日", value: 220, valueText: "220", isEmphasized: true },
      { label: "月", value: null, valueText: null, isEmphasized: false },
    ]);
  });

  it("カロリーのないものだけなら出さず、g の商品がなければ食べた量を添えない", () => {
    expect(find(kind, weeks(0))).toBe(undefined);
    expect(
      find(
        kind,
        Array.from({ length: 7 }, (_, index) =>
          feeding(index + 1, item(20, 40, "ml")),
        ),
      )?.chart,
    ).toMatchObject({ note: null });
  });
});

describe("3 週続けて増えた・減った", () => {
  const kind = "feedingCalorieTrend";

  it("週の平均が 3 週続けて減り、合わせて 10% 以上なら出す", () => {
    expect(find(kind, weeks(220, 229, 238, 246))).toEqual({
      kind,
      group: "attention",
      recordTypes: ["feeding"],
      recordedAt: new Date("2026-12-21T19:00:00Z"),
      hides: [
        { kind: "feedingWeekCaloriesChanged" },
        { kind: "feedingWeekCaloriesUnchanged" },
        { kind: "feedingWeekCaloriesOnlyChanged" },
        { kind: "feedingWeightMonthOneSideChanged" },
      ],
      text: "カロリーが、3週続けて減っています。",
      chart: {
        type: "column",
        columns: [
          ["3週前", 246],
          ["2週前", 238],
          ["先週", 229],
          ["今週", 220],
        ].map(([label, value]) => ({
          label,
          value,
          valueText: `${value}kcal`,
          isEmphasized: label === "今週",
        })),
        average: null,
        note: null,
      },
    });
  });

  it("合わせて 10% が境目で、増えたときも出す", () => {
    expect(find(kind, weeks(181, 190, 195, 200))).toBe(undefined);
    expect(find(kind, weeks(180, 190, 195, 200))).toBeDefined();
    expect(find(kind, weeks(219, 210, 205, 200))).toBe(undefined);
    expect(find(kind, weeks(220, 210, 205, 200))?.text).toBe(
      "カロリーが、3週続けて増えています。",
    );
  });

  it("途中の週が逆に変わった・変わらなかったときは出さない", () => {
    expect(find(kind, weeks(160, 180, 175, 200))).toBe(undefined);
    expect(find(kind, weeks(160, 180, 180, 200))).toBe(undefined);
  });

  it("記録が 5 日に満たない週があれば出さない", () => {
    const records = weeks(160, 180, 190, 200);

    expect(find(kind, records.slice(0, -2))).toBeDefined();
    expect(find(kind, records.slice(0, -3))).toBe(undefined);
  });
});

describe("先週との違い", () => {
  const kind = "feedingWeekCaloriesChanged";

  it("差が 5% 以上なら、1 日の平均を比べて出す", () => {
    expect(find(kind, weeks([220, 58], [236, 62]))).toEqual({
      kind,
      group: "difference",
      recordTypes: ["feeding"],
      recordedAt: new Date("2026-12-21T19:00:00Z"),
      text: "カロリーが、先週より1日16kcal少なめです。",
      chart: {
        type: "comparison",
        groups: [
          {
            title: null,
            bars: [
              {
                label: "この7日",
                value: 220,
                valueText: "220kcal",
                isEmphasized: true,
              },
              {
                label: "前の7日",
                value: 236,
                valueText: "236kcal",
                isEmphasized: false,
              },
            ],
          },
        ],
        note: "食べた量は58g（前の7日は62g）",
      },
    });
  });

  it("差が 5% 未満なら、「ほぼ同じ」をいちばん後ろに出す", () => {
    expect(
      find("feedingWeekCaloriesUnchanged", weeks([220, 58], [224, 59])),
    ).toMatchObject({
      group: "difference",
      placement: "last",
      text: "カロリーは、先週とほぼ同じです。",
      chart: {
        groups: [
          { bars: [{ valueText: "220kcal" }, { valueText: "224kcal" }] },
        ],
        note: "食べた量は58g（前の7日は59g）",
      },
    });
  });

  it("食べた量の差が 5% 未満で、カロリーの差が 10% 以上なら、2 つを並べて出す", () => {
    expect(
      find("feedingWeekCaloriesOnlyChanged", weeks([195, 58], [220, 58])),
    ).toMatchObject({
      group: "difference",
      text: "食べた量は同じで、カロリーが1日25kcal少なめです。",
      chart: {
        type: "comparison",
        groups: [
          {
            title: "カロリー（1日）",
            bars: [
              { label: "この7日", valueText: "195kcal", isEmphasized: true },
              { label: "前の7日", valueText: "220kcal", isEmphasized: false },
            ],
          },
          {
            title: "食べた量（1日）",
            bars: [
              { label: "この7日", valueText: "58g", isEmphasized: true },
              { label: "前の7日", valueText: "58g", isEmphasized: false },
            ],
          },
        ],
        note: null,
      },
    });
  });

  it.each([
    // カロリーの差の境目
    [
      [
        [191, 50],
        [200, 60],
      ],
      "カロリーは、先週とほぼ同じです。",
    ],
    [
      [
        [190, 50],
        [200, 60],
      ],
      "カロリーが、先週より1日10kcal少なめです。",
    ],
    [
      [
        [209, 50],
        [200, 60],
      ],
      "カロリーは、先週とほぼ同じです。",
    ],
    [
      [
        [210, 50],
        [200, 60],
      ],
      "カロリーが、先週より1日10kcal多めです。",
    ],
    // 食べた量が同じときの、カロリーの差の境目
    [
      [
        [181, 60],
        [200, 60],
      ],
      "カロリーが、先週より1日19kcal少なめです。",
    ],
    [
      [
        [180, 60],
        [200, 60],
      ],
      "食べた量は同じで、カロリーが1日20kcal少なめです。",
    ],
    [
      [
        [220, 60],
        [200, 60],
      ],
      "食べた量は同じで、カロリーが1日20kcal多めです。",
    ],
    // 食べた量の差の境目
    [
      [
        [180, 96],
        [200, 100],
      ],
      "食べた量は同じで、カロリーが1日20kcal少なめです。",
    ],
    [
      [
        [180, 95],
        [200, 100],
      ],
      "カロリーが、先週より1日20kcal少なめです。",
    ],
  ] as [[number, number][], string][])(
    "%j では 1 枚だけ出す：%s",
    (amounts, text) => {
      expect(weekTexts(weeks(...amounts))).toEqual([text]);
    },
  );

  it("どちらの週にも 5 日以上の記録があるときだけ出す", () => {
    const records = weeks(220, 236);

    expect(weekTexts(records.slice(2, -2))).toHaveLength(1);
    expect(weekTexts(records.slice(3))).toEqual([]);
    expect(weekTexts(records.slice(0, -3))).toEqual([]);
  });

  it("記録のない日・基準量のない記録がある日・途中のきょうがあっても、平均は小さく出ない", () => {
    const records = weeks(220, 220).slice(1, -1);

    expect(
      find("feedingWeekCaloriesUnchanged", [
        ...records,
        feeding(0, item(10)),
        // 量のわかる記録もある日に、わからない記録と、一部の商品だけがわかる記録を足す
        feeding(3, item(null, null)),
        feeding(10, item(5), item(null, null)),
      ])?.chart,
    ).toMatchObject({
      groups: [{ bars: [{ value: 220 }, { value: 220 }] }],
      note: "食べた量は60g（前の7日は60g）",
    });
  });

  it("同じ日の記録はまとめ、飲んだ量（ml）は食べた量に足さない", () => {
    const milk = Array.from({ length: 14 }, (_, index) =>
      feeding(index + 1, item(30, 40, "ml")),
    );

    expect(
      find("feedingWeekCaloriesUnchanged", [...weeks(220, 220), ...milk])
        ?.chart,
    ).toMatchObject({
      groups: [{ bars: [{ value: 250 }, { value: 250 }] }],
      note: "食べた量は60g（前の7日は60g）",
    });
    expect(find("feedingWeekCaloriesUnchanged", milk)?.chart).toMatchObject({
      note: null,
    });
  });

  it("食べた量がわからない（ml だけの）週は、食べた量が同じとは言わない", () => {
    const milk = (kcal: number, firstDay: number) =>
      Array.from({ length: 7 }, (_, index) =>
        feeding(firstDay + index, item(kcal, 40, "ml")),
      );

    expect(weekTexts([...milk(20, 1), ...milk(30, 8)])).toEqual([
      "カロリーが、先週より1日10kcal少なめです。",
    ]);
  });
});
