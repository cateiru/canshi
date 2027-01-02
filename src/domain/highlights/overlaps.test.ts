import { describe, expect, it } from "vitest";
import {
  calorieSources,
  sameCalories,
} from "@/testing/highlights/calorieSources";
import { evaluateHighlightSet } from "@/testing/highlights/evaluateHighlightSet";
import { expense } from "@/testing/highlights/expense";
import { hospitalVisit } from "@/testing/highlights/hospitalVisit";
import {
  everyDay,
  medicationSources,
} from "@/testing/highlights/medicationSources";
import { symptomSources } from "@/testing/highlights/symptomSources";
import { waterRecord } from "@/testing/highlights/waterRecord";
import { weightRecord } from "@/testing/highlights/weightRecord";
import { HIGHLIGHT_SETS } from ".";
import { arrangeHighlights } from "./highlight";
import type { HighlightPoopRecord, HighlightSources } from "./sources";

const TODAY = "2026-12-22";
const MS_PER_DAY = 24 * 60 * 60 * 1000;

type Sources = Partial<HighlightSources>;

/** 条件を満たしたカードの種類と、そのうち、省かずに出すもの */
function evaluate(sources: Sources) {
  const met = HIGHLIGHT_SETS.flatMap((set) =>
    evaluateHighlightSet(set, { today: TODAY, sources }),
  );
  const kindsOf = (highlights: typeof met) =>
    highlights.map(({ kind }) => kind);
  return { met: kindsOf(met), shown: kindsOf(arrangeHighlights(met)) };
}

/** 今週から 1 週ずつさかのぼった、1 日のカロリー */
const weeklyCalories = (...weeks: number[]) =>
  calorieSources(
    TODAY,
    weeks.flatMap((kcal, index) => sameCalories(1 + index * 7, 7, kcal)),
  );

/** 29 日前からきのうまで、1 日 1 回のうんち。`states` の日（何日前か）だけ、「ふつう」以外にする */
const dailyPoops = (
  states: Record<number, HighlightPoopRecord["consistency"]>,
): Pick<HighlightSources, "poopRecords"> => ({
  poopRecords: Array.from({ length: 29 }, (_, index) => 29 - index).map(
    (daysAgo) => ({
      occurredAt: new Date(
        Date.parse(`${TODAY}T08:00:00Z`) - daysAgo * MS_PER_DAY,
      ),
      consistency: states[daysAgo] ?? "normal",
      amount: null,
      color: null,
      hasBlood: false,
      hasForeignObject: false,
    }),
  ),
});

const vomits = (
  ...dates: string[]
): Pick<HighlightSources, "vomitRecords"> => ({
  vomitRecords: dates.map((date) => ({
    occurredAt: new Date(`${date}T08:00:00Z`),
    hasBlood: false,
    hasForeignObject: false,
    lastFedAt: null,
  })),
});

const weights = (
  ...records: [date: string, kilograms: number][]
): Pick<HighlightSources, "weightRecords"> => ({
  weightRecords: records.map((record) => weightRecord(...record)),
});

/** 1 週間前に始めた商品と、その後に 3 回あった「柔らかい」うんち */
const newProductWithSoftPoops: Sources = {
  ...dailyPoops({ 5: "soft", 4: "soft", 3: "soft" }),
  newFoodProducts: [
    {
      name: "まぐろのパウチ",
      startedAt: new Date("2026-12-15T07:00:00Z"),
      fedDates: ["2026-12-15", "2026-12-21"],
      feedingSince: new Date("2025-01-01T07:00:00Z"),
    },
  ],
};

const DECREASED_VOMITS = [
  "2026-10-01",
  "2026-11-01",
  "2026-11-05",
  "2026-11-10",
  "2026-11-20",
  "2026-12-01",
];

describe("同じことを伝えるカードは、片方だけを出す", () => {
  it.each<[shown: string, hidden: string[], sources: Sources]>([
    [
      "feedingCalorieTrend",
      ["feedingWeekCaloriesChanged", "feedingWeightMonthOneSideChanged"],
      {
        ...weeklyCalories(200, 220, 240, 260, 280),
        ...weights(["2026-11-22", 4.2], ["2026-12-20", 4.2]),
      },
    ],
    [
      "feedingCalorieTrend",
      ["feedingWeekCaloriesUnchanged"],
      weeklyCalories(220, 229, 238, 246),
    ],
    [
      "feedingCalorieTrend",
      ["feedingWeekCaloriesOnlyChanged"],
      weeklyCalories(200, 230, 260, 290),
    ],
    [
      "waterIntakeTrend",
      ["waterWeekIntakeChanged"],
      {
        waterRecords: [100, 120, 140, 160].flatMap((ml, week) =>
          Array.from({ length: 7 }, (_, day) =>
            waterRecord(TODAY, 28 - week * 7 - day, { estimatedIntakeMl: ml }),
          ),
        ),
      },
    ],
    [
      "weightMonthChanged",
      ["feedingWeightMonthOneSideChanged"],
      {
        ...weeklyCalories(220, 220, 220, 220, 220),
        ...weights(["2026-11-22", 4.2], ["2026-12-20", 3.9]),
      },
    ],
    [
      "feedingWeightMonthOneSideChanged",
      ["weightSincePrevious"],
      {
        ...weeklyCalories(220, 220, 220, 220, 220),
        ...weights(["2026-11-22", 4.2], ["2026-12-20", 4.08]),
      },
    ],
    [
      "feedingPoopNewProductConsistency",
      ["feedingNewFoodProduct", "poopConsistencyWeekChanged"],
      newProductWithSoftPoops,
    ],
    [
      "poopUnusualConsistencyRun",
      ["poopConsistencyWeekChanged"],
      dailyPoops({ 3: "soft", 2: "soft", 1: "liquid" }),
    ],
    [
      "poopConsistencyRecovered",
      ["poopConsistencyWeekChanged"],
      dailyPoops({ 7: "hard", 6: "hard" }),
    ],
    [
      "vomitFrequentWeek",
      ["vomitCountIncreased"],
      vomits("2026-10-01", "2026-12-20", "2026-12-21", "2026-12-22"),
    ],
    [
      "vomitFrequentWeek",
      ["vomitCountDecreased"],
      vomits(
        "2026-10-01",
        ...["01", "02", "05", "10", "20"].map((day) => `2026-11-${day}`),
        ...["2026-12-20", "2026-12-21", "2026-12-22"],
      ),
    ],
    ["vomitElapsed", ["vomitCountDecreased"], vomits(...DECREASED_VOMITS)],
    [
      "hospitalVisitVomitFree",
      ["vomitElapsed", "vomitCountDecreased"],
      {
        ...vomits(...DECREASED_VOMITS),
        hospitalVisits: [hospitalVisit("2026-12-02", { symptomType: "嘔吐" })],
      },
    ],
    [
      "symptomUnresolved",
      ["symptomStatusChanged"],
      symptomSources({
        onset: "2026-12-10",
        changes: [
          ["2026-12-10", "ongoing"],
          ["2026-12-20", "improving"],
        ],
      }),
    ],
    [
      "medicationSymptomImproved",
      ["symptomResolved"],
      {
        ...symptomSources({
          onset: "2026-12-10",
          changes: [
            ["2026-12-10", "ongoing"],
            ["2026-12-20", "resolved"],
          ],
        }),
        ...medicationSources({ symptomId: "symptom-0", start: "2026-12-12" }),
      },
    ],
    [
      "symptomRepeated",
      ["hospitalVisitRepeatedReason"],
      {
        ...symptomSources(
          { onset: "2026-03-01", oldStatus: "resolved" },
          { onset: "2026-12-10" },
        ),
        hospitalVisits: ["2026-03-02", "2026-12-11"].map((date) =>
          hospitalVisit(date, { symptomType: "涙目" }),
        ),
      },
    ],
    [
      "medicationFailed",
      ["medicationGivenCount"],
      medicationSources({
        start: "2026-11-01",
        given: everyDay("2026-12-08", "2026-12-21", "08:00"),
        failed: ["2026-12-20 20:00", "2026-12-21 20:00"],
      }),
    ],
    [
      "shampooIntervalExceeded",
      ["shampooElapsed"],
      {
        shampooPerformedAts: ["2026-05-01", "2026-07-01", "2026-09-01"].map(
          (date) => new Date(`${date}T20:00:00Z`),
        ),
      },
    ],
    [
      "expenseCategoryDifference",
      ["expenseMonthDifference"],
      {
        expenses: [
          expense("2026-10-05", 1000),
          expense("2026-11-05", 3000),
          expense("2026-12-05", 5000),
        ],
      },
    ],
  ])("%s は %j を省く", (kind, hidden, sources) => {
    const { met, shown } = evaluate(sources);

    expect(met).toEqual(expect.arrayContaining([kind, ...hidden]));
    expect(shown).toContain(kind);
    expect(shown.filter((other) => hidden.includes(other))).toEqual([]);
  });

  it.each<[label: string, kinds: string[], sources: Sources]>([
    [
      "1 か月前と前回が違う測定のとき",
      ["feedingWeightMonthOneSideChanged", "weightSincePrevious"],
      {
        ...weeklyCalories(220, 220, 220, 220, 220),
        ...weights(
          ["2026-11-22", 4.2],
          ["2026-12-10", 4.15],
          ["2026-12-20", 4.08],
        ),
      },
    ],
    [
      "落ち着いた状態と、減った状態が違うとき",
      ["poopConsistencyRecovered", "poopConsistencyWeekChanged"],
      dailyPoops({ 14: "soft", 13: "soft", 12: "soft", 7: "hard" }),
    ],
    [
      "新しく始めたのが、別の商品のとき",
      ["feedingPoopNewProductConsistency", "feedingNewFoodProduct"],
      {
        ...newProductWithSoftPoops,
        newFoodProducts: [
          {
            name: "ささみのパウチ",
            startedAt: new Date("2026-12-21T07:00:00Z"),
            fedDates: ["2026-12-21"],
            feedingSince: new Date("2025-01-01T07:00:00Z"),
          },
          ...(newProductWithSoftPoops.newFoodProducts ?? []),
        ],
      },
    ],
    [
      "薬でよくなった症状と、解消した症状が違うとき",
      ["medicationSymptomImproved", "symptomResolved"],
      {
        ...symptomSources(
          {
            onset: "2026-12-10",
            changes: [
              ["2026-12-10", "ongoing"],
              ["2026-12-20", "improving"],
            ],
          },
          {
            name: "下痢",
            onset: "2026-12-11",
            changes: [
              ["2026-12-11", "ongoing"],
              ["2026-12-19", "resolved"],
            ],
          },
        ),
        ...medicationSources({ symptomId: "symptom-0", start: "2026-12-12" }),
      },
    ],
    [
      "くり返している症状と、通院の理由が違うとき",
      ["symptomRepeated", "hospitalVisitRepeatedReason"],
      {
        ...symptomSources(
          { onset: "2026-03-01", oldStatus: "resolved" },
          { onset: "2026-12-10" },
        ),
        hospitalVisits: ["2026-03-02", "2026-12-11"].map((date) =>
          hospitalVisit(date, { reason: "爪切り" }),
        ),
      },
    ],
    [
      "変わった分類が 2 つ以上あるとき",
      ["expenseCategoryDifference", "expenseMonthDifference"],
      {
        expenses: [
          expense("2026-10-05", 1000),
          expense("2026-11-05", 3000),
          expense("2026-12-05", 5000),
          expense("2026-12-06", 800, "toy"),
        ],
      },
    ],
  ])("%s は、どちらも出す", (_, kinds, sources) => {
    expect(evaluate(sources).shown).toEqual(expect.arrayContaining(kinds));
  });
});
