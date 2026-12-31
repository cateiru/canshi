import { expect, it } from "vitest";
import type {
  HighlightFeedingItem,
  HighlightWaterRecord,
} from "@/domain/highlights/sources";
import { evaluateHighlightSet } from "@/testing/highlights/evaluateHighlightSet";
import { feedingItem, feedingRecord } from "@/testing/highlights/feedingRecord";
import { waterRecord } from "@/testing/highlights/waterRecord";
import { FEEDING_WATER_HIGHLIGHTS } from "./feedingWater";

const TODAY = "2026-12-22";

const DRY = feedingItem();
const WET = feedingItem({ textureType: "wet" });
const SOUP = feedingItem({ textureType: "soup" });

/** `daysAgo` 日前に食べたものと、飲んだ量（ml） */
type Day = [
  daysAgo: number,
  items: HighlightFeedingItem[],
  intakeMl: number | null,
  water?: Partial<HighlightWaterRecord>,
];

const evaluate = (days: Day[]) =>
  evaluateHighlightSet(FEEDING_WATER_HIGHLIGHTS, {
    today: TODAY,
    sources: {
      feedingRecords: days.map(([daysAgo, items]) =>
        feedingRecord(TODAY, daysAgo, items),
      ),
      waterRecords: days
        .map(([daysAgo, , estimatedIntakeMl, values]) =>
          waterRecord(TODAY, daysAgo, { estimatedIntakeMl, ...values }),
        )
        .reverse(),
    },
  });

const textOf = (days: Day[]) => evaluate(days).map(({ text }) => text);

/** `from` 日前からさかのぼる `count` 日を、同じ内容にする */
const daysOf = (
  from: number,
  count: number,
  items: HighlightFeedingItem[],
  intakeMl: number | null,
  water?: Partial<HighlightWaterRecord>,
) =>
  Array.from(
    { length: count },
    (_, index): Day => [from + index, items, intakeMl, water],
  );

it("ウェットフードを食べた日と、ドライフードだけの日の、飲んだ量の平均を比べる", () => {
  expect(
    evaluate([
      // ドライフードと一緒でも、ウェットフードの日
      ...daysOf(1, 4, [WET, DRY], 76),
      ...daysOf(5, 1, [WET], 86),
      ...daysOf(6, 5, [DRY], 98),
    ]),
  ).toEqual([
    {
      kind: "feedingWaterWetFoodIntake",
      group: "habit",
      recordTypes: ["feeding", "water"],
      recordedAt: new Date("2026-12-21T19:00:00Z"),
      text: "ウェットフードの日は、水を20ml少なめに飲んでいます。",
      chart: {
        type: "comparison",
        groups: [
          {
            title: null,
            bars: [
              {
                label: "ウェット",
                value: 78,
                valueText: "78ml",
                isEmphasized: true,
              },
              {
                label: "ドライだけ",
                value: 98,
                valueText: "98ml",
                isEmphasized: false,
              },
            ],
          },
        ],
        note: null,
      },
    },
  ]);
});

it("差が 10% 以上のときに出し、多いときは「多め」と書く", () => {
  const texts = (wetMl: number) =>
    textOf([...daysOf(1, 5, [WET], wetMl), ...daysOf(6, 5, [DRY], 100)]);

  expect(texts(91)).toEqual([]);
  expect(texts(90)).toEqual([
    "ウェットフードの日は、水を10ml少なめに飲んでいます。",
  ]);
  expect(texts(109)).toEqual([]);
  expect(texts(110)).toEqual([
    "ウェットフードの日は、水を10ml多めに飲んでいます。",
  ]);
});

it("どちらの日も 5 日以上あるときだけ出す。途中のきょうと、28 日より前は数えない", () => {
  const dry = daysOf(10, 5, [DRY], 98);
  const wet = daysOf(1, 4, [WET], 78);

  expect(textOf([...wet, ...dry])).toEqual([]);
  expect(textOf([[0, [WET], 78], ...wet, ...dry])).toEqual([]);
  expect(textOf([...wet, ...dry, [29, [WET], 78]])).toEqual([]);
  expect(textOf([...wet, ...dry, [28, [WET], 78]])).toHaveLength(1);
  expect(textOf([...wet, [5, [WET], 78], ...dry.slice(1)])).toEqual([]);
});

it("飲んだ量がわからない日・こぼれた日・スープを食べた日は、どちらにも数えない", () => {
  const base = [...daysOf(1, 5, [WET], 78), ...daysOf(10, 5, [DRY], 98)];
  const expected = ["ウェットフードの日は、水を20ml少なめに飲んでいます。"];

  expect(
    textOf([
      ...base,
      [20, [WET], null],
      [21, [WET], 900, { hasSpill: true }],
      [22, [WET, SOUP], 900],
      [23, [DRY, SOUP], 900],
    ]),
  ).toEqual(expected);
  // 除いた日だけで 5 日になっても出さない
  expect(textOf([...base.slice(1), [20, [WET], null]])).toEqual([]);
});

it("すべて残したウェットフードは、食べたことにしない", () => {
  const leftWet = feedingItem({ textureType: "wet", estimatedIntakeG: 0 });
  const dry = daysOf(10, 5, [DRY, leftWet], 98);

  expect(textOf([...daysOf(1, 5, [WET], 78), ...dry])).toEqual([
    "ウェットフードの日は、水を20ml少なめに飲んでいます。",
  ]);
});
