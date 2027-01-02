import { expect, it } from "vitest";
import type { HighlightPoopRecord } from "@/domain/highlights/sources";
import { evaluateHighlightSet } from "@/testing/highlights/evaluateHighlightSet";
import { FEEDING_POOP_HIGHLIGHTS } from "./feedingPoop";

type Consistency = HighlightPoopRecord["consistency"];
type Product = [name: string, startedAt: string];

const TODAY = "2026-12-22";
const WET: Product = ["ウェットフード まぐろ味", "2026-12-15T19:00:00Z"];
/** `WET` を始める 14 日前の日の記録。前と比べられるようにする */
const FIRST: [string, Consistency] = ["2026-12-01T23:00:00Z", "normal"];

/** `products` は、はじめて記録した日が新しい順。`poops` は古い順 */
const evaluate = (
  products: Product[],
  poops: [at: string, consistency: Consistency][],
  feedingSince = "2026-10-01T07:00:00Z",
) =>
  evaluateHighlightSet(FEEDING_POOP_HIGHLIGHTS, {
    today: TODAY,
    sources: {
      newFoodProducts: products.map(([name, startedAt]) => ({
        name,
        startedAt: new Date(startedAt),
        // 1 回だけあげた商品でも、その後のうんちを伝える
        fedDates: [startedAt.slice(0, 10)],
        feedingSince: new Date(feedingSince),
      })),
      poopRecords: poops.map(([at, consistency]) => ({
        occurredAt: new Date(at),
        consistency,
        amount: null,
        color: null,
        hasBlood: false,
        hasForeignObject: false,
      })),
    },
  });

const textOf = (...args: Parameters<typeof evaluate>) =>
  evaluate(...args).map(({ text }) => text);

it("はじめての商品を始めてから増えた状態を、前の 14 日と横棒で比べる", () => {
  expect(
    evaluate(
      [WET],
      [
        FIRST,
        ["2026-12-15T19:00:00Z", "soft"],
        ["2026-12-18T08:00:00Z", "soft"],
        ["2026-12-20T08:00:00Z", "soft"],
        ["2026-12-21T08:00:00Z", "normal"],
      ],
    ),
  ).toEqual([
    {
      kind: "feedingPoopNewProductConsistency",
      group: "attention",
      recordTypes: ["feeding", "poop"],
      recordedAt: new Date("2026-12-20T08:00:00Z"),
      hides: [
        { kind: "feedingNewFoodProduct", topic: "ウェットフード まぐろ味" },
        { kind: "poopConsistencyWeekChanged", topic: "soft" },
      ],
      text: "「ウェットフード まぐろ味」を始めてから、「柔らかい」うんちが3回ありました。",
      chart: {
        type: "comparison",
        groups: [
          {
            title: null,
            bars: [
              {
                label: "始めた後",
                value: 3,
                valueText: "3回",
                isEmphasized: true,
              },
              {
                label: "始める前",
                value: 0,
                valueText: "0回",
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

it("前より 2 回以上増えたときだけ出す。前の 14 日より前と、始める前の同じ日の記録は、始めた後に数えない", () => {
  const before: [string, Consistency] = ["2026-12-15T18:59:00Z", "soft"];
  const after: [string, Consistency][] = [
    ["2026-12-16T08:00:00Z", "soft"],
    ["2026-12-22T08:00:00Z", "soft"],
  ];

  expect(textOf([WET], [FIRST, before, ...after])).toEqual([]);
  // 12 月 1 日からの 14 日より前の記録は、比べない
  expect(
    textOf([WET], [["2026-11-30T23:59:00Z", "soft"], FIRST, ...after]),
  ).toEqual([
    "「ウェットフード まぐろ味」を始めてから、「柔らかい」うんちが2回ありました。",
  ]);
  expect(
    textOf([WET], [FIRST, before, ...after, ["2026-12-22T09:00:00Z", "soft"]]),
  ).toEqual([
    "「ウェットフード まぐろ味」を始めてから、「柔らかい」うんちが3回ありました。",
  ]);
});

it("減ったときと、「ふつう」が増えたときは出さない", () => {
  expect(
    textOf(
      [WET],
      [
        ["2026-12-01T08:00:00Z", "soft"],
        ["2026-12-05T08:00:00Z", "soft"],
        ["2026-12-16T08:00:00Z", "normal"],
        ["2026-12-17T08:00:00Z", "normal"],
      ],
    ),
  ).toEqual([]);
});

it("いくつかの状態が増えていれば、いちばん増えたものを伝える", () => {
  expect(
    textOf(
      [WET],
      [
        FIRST,
        ["2026-12-16T08:00:00Z", "soft"],
        ["2026-12-16T20:00:00Z", "soft"],
        ["2026-12-17T08:00:00Z", "liquid"],
        ["2026-12-17T20:00:00Z", "liquid"],
        ["2026-12-18T08:00:00Z", "liquid"],
      ],
    ),
  ).toEqual([
    "「ウェットフード まぐろ味」を始めてから、「液体」のうんちが3回ありました。",
  ]);
});

it("前の 14 日の途中からうんちの記録を始めたときは、比べられないため出さない", () => {
  const after: [string, Consistency][] = [
    ["2026-12-16T08:00:00Z", "soft"],
    ["2026-12-17T08:00:00Z", "soft"],
  ];

  expect(textOf([WET], [FIRST, ...after])).toHaveLength(1);
  expect(textOf([WET], [["2026-12-02T00:00:00Z", "normal"], ...after])).toEqual(
    [],
  );
  expect(textOf([WET], [])).toEqual([]);
});

it("新しく始めた商品から順に、当てはまるものを 1 つだけ伝える", () => {
  const poops: [string, Consistency][] = [
    ["2026-11-25T08:00:00Z", "normal"],
    ["2026-12-12T08:00:00Z", "soft"],
    ["2026-12-13T08:00:00Z", "soft"],
    ["2026-12-16T08:00:00Z", "soft"],
  ];
  const older: Product = ["スープ かつお味", "2026-12-10T07:00:00Z"];

  // まぐろ味の後は、前より減っている
  expect(textOf([WET, older], poops)).toEqual([
    "「スープ かつお味」を始めてから、「柔らかい」うんちが3回ありました。",
  ]);
  expect(
    textOf(
      [WET, older],
      [
        ...poops,
        ["2026-12-17T08:00:00Z", "soft"],
        ["2026-12-18T08:00:00Z", "soft"],
        ["2026-12-19T08:00:00Z", "soft"],
      ],
    ),
  ).toEqual([
    "「ウェットフード まぐろ味」を始めてから、「柔らかい」うんちが4回ありました。",
  ]);
});

it("ごはんの記録を始めた日の商品は、前からあげていたかもしれないため出さない", () => {
  const poops: [string, Consistency][] = [
    FIRST,
    ["2026-12-16T08:00:00Z", "soft"],
    ["2026-12-17T08:00:00Z", "soft"],
  ];

  expect(textOf([WET], poops, "2026-12-14T07:00:00Z")).toHaveLength(1);
  expect(textOf([WET], poops, "2026-12-15T07:00:00Z")).toEqual([]);
});
