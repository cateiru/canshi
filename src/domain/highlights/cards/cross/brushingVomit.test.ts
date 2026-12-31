import { expect, it } from "vitest";
import {
  addDays,
  localDateKey,
  parseDateOnly,
} from "@/domain/notifications/rules/localDate";
import { brushingRecord } from "@/testing/highlights/brushingRecord";
import { evaluateHighlightSet } from "@/testing/highlights/evaluateHighlightSet";
import { BRUSHING_VOMIT_HIGHLIGHTS } from "./brushingVomit";

const TODAY = "2026-12-22";

const dateOf = (daysAgo: number) =>
  localDateKey(addDays(parseDateOnly(TODAY), -daysAgo));

/** 何日前の 20 時に、どの抜け毛の量でブラッシングしたか。古い順に渡す */
type Brushing = [daysAgo: number, shedAmount?: "more" | "usual"];

/** 抜け毛が「多い」日が 2 日と、「いつも通り」の日が 1 日 */
const BRUSHINGS: Brushing[] = [
  [40, "more"],
  [20, "more"],
  [10, "usual"],
];

/** `vomits` は、何日前の何時に吐いたか。古い順に渡す */
const evaluate = (
  brushings: Brushing[],
  vomits: [daysAgo: number, time?: string][],
) =>
  evaluateHighlightSet(BRUSHING_VOMIT_HIGHLIGHTS, {
    today: TODAY,
    sources: {
      brushingRecords: brushings.map(([daysAgo, shedAmount = null]) =>
        brushingRecord(dateOf(daysAgo), { shedAmount }),
      ),
      vomitRecords: vomits.map(([daysAgo, time = "08:00"]) => ({
        occurredAt: new Date(`${dateOf(daysAgo)}T${time}:00Z`),
        hasBlood: false,
        hasForeignObject: false,
        lastFedAt: null,
      })),
    },
  });

const textOf = (...args: Parameters<typeof evaluate>) =>
  evaluate(...args).map(({ text }) => text);

const textFor = (count: number) =>
  `抜け毛が「多い」日のあと3日以内に、嘔吐が${count}回ありました。`;

it("抜け毛が「多い」日のあと 3 日以内の嘔吐を、ほかの嘔吐と四角で分ける", () => {
  expect(evaluate(BRUSHINGS, [[38], [19], [5]])).toEqual([
    {
      kind: "brushingVomitAfterHeavyShedding",
      group: "habit",
      recordTypes: ["brushing", "vomit"],
      recordedAt: new Date("2026-12-17T08:00:00Z"),
      text: textFor(2),
      chart: {
        type: "count",
        filledCount: 2,
        outlinedCount: 1,
        note: "塗りは3日以内の嘔吐 2回、枠はそれ以外の嘔吐 1回",
      },
    },
  ]);
});

it("すべてが 3 日以内なら、枠の説明を付けない", () => {
  expect(evaluate(BRUSHINGS, [[39], [38], [19]])).toMatchObject([
    {
      text: textFor(3),
      chart: {
        filledCount: 3,
        outlinedCount: 0,
        note: "塗りは3日以内の嘔吐 3回",
      },
    },
  ]);
});

it("ブラッシングのあとから、3 日後の終わりまでを「3 日以内」にする", () => {
  const texts = (...vomit: [daysAgo: number, time: string]) =>
    textOf(BRUSHINGS, [[39], vomit, [5]]);

  expect(texts(20, "19:59")).toEqual([]);
  expect(texts(20, "20:00")).toEqual([textFor(2)]);
  expect(texts(17, "23:59")).toEqual([textFor(2)]);
  expect(texts(16, "00:00")).toEqual([]);
});

it("嘔吐の半分以上が 3 日以内のときだけ出す", () => {
  expect(textOf(BRUSHINGS, [[39], [19], [6], [5]])).toEqual([textFor(2)]);
  expect(textOf(BRUSHINGS, [[39], [19], [6], [5], [4]])).toEqual([]);
});

it("きょうまでの 90 日に、ブラッシングと嘔吐が 3 回以上あるときに出す", () => {
  expect(textOf(BRUSHINGS, [[39], [19]])).toEqual([]);
  expect(textOf(BRUSHINGS.slice(0, 2), [[39], [38], [19]])).toEqual([]);

  // 89 日前までを数える
  const brushingsFrom = (daysAgo: number): Brushing[] => [
    [daysAgo],
    ...BRUSHINGS.slice(0, 2),
  ];
  expect(textOf(brushingsFrom(89), [[39], [38], [19]])).toEqual([textFor(3)]);
  expect(textOf(brushingsFrom(90), [[39], [38], [19]])).toEqual([]);
  expect(textOf(BRUSHINGS, [[89], [39], [19]])).toEqual([textFor(2)]);
  expect(textOf(BRUSHINGS, [[90], [39], [19]])).toEqual([]);
});

it("期間より前の「多い」日のあとの嘔吐も、3 日以内に入れる", () => {
  expect(textOf([[91, "more"], ...BRUSHINGS], [[89], [19], [5]])).toEqual([
    textFor(2),
  ]);
});

it("いつも抜け毛が「多い」ねこでは出さない", () => {
  // 「多い」日と、そのあと 3 日以内の日が、44 日前からきのうまで重ならずに並ぶ
  const heavy = Array.from(
    { length: 11 },
    (_, index): Brushing => [44 - index * 4, "more"],
  );
  const vomits: [number][] = [[7], [6], [5]];

  // 90 日のうち 45 日と 46 日
  expect(textOf([...heavy, [0, "more"]], vomits)).toEqual([textFor(3)]);
  expect(textOf([[46, "more"], ...heavy], vomits)).toEqual([]);
});
