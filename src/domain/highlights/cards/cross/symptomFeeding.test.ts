import { expect, it } from "vitest";
import {
  calorieSources,
  sameCalories,
} from "@/testing/highlights/calorieSources";
import { evaluateHighlightSet } from "@/testing/highlights/evaluateHighlightSet";
import { symptomSources } from "@/testing/highlights/symptomSources";
import { SYMPTOM_FEEDING_HIGHLIGHTS } from "./symptomFeeding";

const TODAY = "2026-12-22";
/** 10 日前 */
const ONSET = "2026-12-12";

type Symptom = Parameters<typeof symptomSources>[number];

const evaluate = (
  symptoms: Symptom[],
  calories: Parameters<typeof calorieSources>[1],
) =>
  evaluateHighlightSet(SYMPTOM_FEEDING_HIGHLIGHTS, {
    today: TODAY,
    sources: {
      ...symptomSources(...symptoms),
      ...calorieSources(TODAY, calories),
    },
  });

const textOf = (...args: Parameters<typeof evaluate>) =>
  evaluate(...args).map(({ text }) => text);

/** `ONSET` の次の日からきのうまでが `after`、前の 14 日が `before` */
const aroundOnset = (after: number, before: number) => [
  ...sameCalories(1, 9, after),
  ...sameCalories(11, 14, before),
];

const FEWER_TEXT = "「涙目」が始まってから、カロリーが1日23kcal少なめです。";

it("症状が始まる前の 14 日と、始まった後の平均を、横棒で比べる", () => {
  expect(evaluate([{ onset: ONSET }], aroundOnset(205, 228))).toEqual([
    {
      kind: "symptomFeedingCalories",
      group: "attention",
      recordTypes: ["symptom", "feeding"],
      recordedAt: new Date("2026-12-21T19:00:00Z"),
      text: FEWER_TEXT,
      chart: {
        type: "comparison",
        groups: [
          {
            title: null,
            bars: [
              {
                label: "始まった後",
                value: 205,
                valueText: "205kcal",
                isEmphasized: true,
              },
              {
                label: "始まる前",
                value: 228,
                valueText: "228kcal",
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
  const texts = (after: number) =>
    textOf([{ onset: ONSET }], aroundOnset(after, 200));

  expect(texts(181)).toEqual([]);
  expect(texts(180)).toEqual([
    "「涙目」が始まってから、カロリーが1日20kcal少なめです。",
  ]);
  expect(texts(219)).toEqual([]);
  expect(texts(220)).toEqual([
    "「涙目」が始まってから、カロリーが1日20kcal多めです。",
  ]);
});

it("始まった日・途中のきょう・始まる 14 日より前は、どちらにも入れない", () => {
  expect(
    textOf(
      [{ onset: ONSET }],
      [...aroundOnset(205, 228), [0, 10], [10, 9000], [25, 9000]],
    ),
  ).toEqual([FEWER_TEXT]);
});

it("前と後の両方に、5 日以上の記録があるときだけ出す", () => {
  const after = sameCalories(1, 5, 205);
  const before = sameCalories(11, 5, 228);
  const texts = (calories: typeof after) =>
    textOf([{ onset: ONSET }], calories);

  expect(texts([...after, ...before])).toEqual([FEWER_TEXT]);
  expect(texts([...after.slice(1), ...before])).toEqual([]);
  expect(texts([...after, ...before.slice(1)])).toEqual([]);
});

it("始まってから 30 日間だけ出す。古い日は、日ごとの合計から読む", () => {
  // 29 日前と 30 日前
  const calories = (daysAgo: number) => [
    ...sameCalories(1, daysAgo - 1, 205),
    ...sameCalories(daysAgo + 1, 14, 228),
  ];

  expect(textOf([{ onset: "2026-11-23" }], calories(29))).toEqual([FEWER_TEXT]);
  expect(textOf([{ onset: "2026-11-22" }], calories(30))).toEqual([]);
});

it("解消した症状では出さず、改善した症状では出す", () => {
  const calories = aroundOnset(205, 228);

  expect(
    textOf(
      [
        {
          onset: ONSET,
          changes: [
            [ONSET, "ongoing"],
            ["2026-12-20", "improving"],
          ],
        },
      ],
      calories,
    ),
  ).toEqual([FEWER_TEXT]);
  expect(
    textOf(
      [
        {
          onset: ONSET,
          changes: [
            [ONSET, "ongoing"],
            ["2026-12-20", "resolved"],
          ],
        },
      ],
      calories,
    ),
  ).toEqual([]);
});

it("いったん解消した症状は、また始まった日から比べる。前に解消していたかわからない症状では出さない", () => {
  const calories = aroundOnset(205, 228);

  expect(
    textOf(
      [
        {
          onset: "2026-06-01",
          changes: [
            ["2026-06-01", "ongoing"],
            ["2026-06-10", "resolved"],
            [ONSET, "ongoing"],
          ],
        },
      ],
      calories,
    ),
  ).toEqual([FEWER_TEXT]);
  expect(
    textOf(
      [
        {
          onset: ONSET,
          oldStatus: "resolved",
          changes: [["2026-12-20", "ongoing"]],
        },
      ],
      calories,
    ),
  ).toEqual([]);
});

it("いくつもあれば差のいちばん大きいものを伝え、同じ日に始まったものは名前を並べる", () => {
  const calories = [
    ...sameCalories(1, 5, 150),
    ...sameCalories(6, 4, 190),
    ...sameCalories(11, 14, 228),
  ];

  expect(
    textOf(
      [
        { onset: ONSET },
        { onset: ONSET, name: "くしゃみ" },
        // 6 日前。前の 14 日には、涙目が始まった後の日も入る
        { onset: "2026-12-16", name: "下痢" },
      ],
      calories,
    ),
  ).toEqual(["「下痢」が始まってから、カロリーが1日69kcal少なめです。"]);
  expect(
    textOf([{ onset: ONSET }, { onset: ONSET, name: "くしゃみ" }], calories),
  ).toEqual([
    "「涙目」「くしゃみ」が始まってから、カロリーが1日60kcal少なめです。",
  ]);
});

it("始まる前が 0kcal なら、割合にできないため出さない", () => {
  expect(textOf([{ onset: ONSET }], aroundOnset(205, 0))).toEqual([]);
});
