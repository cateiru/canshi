import { defineHighlightSet, type HighlightCard } from "../../definition";
import type { MonthlyAverage } from "../../sources";
import { formatKcal } from "../feeding/dailyTotals";
import { toWeightInput, type WeightInput } from "../weight/weights";
import { perKilogramContent } from "./perKilogram";

type FeedingWeightInput = {
  feedingMonths: readonly MonthlyAverage[];
  weight: WeightInput;
};

/** 体重 1kg あたりの、1 日のカロリー */
const caloriesPerKilogram: HighlightCard<FeedingWeightInput> = {
  kind: "feedingWeightCaloriesPerKilogram",
  group: "habit",
  recordTypes: ["feeding", "weight"],
  evaluate: ({ feedingMonths, weight }, { today }) =>
    perKilogramContent(
      feedingMonths,
      weight,
      today,
      formatKcal,
      (kcal) => `カロリーは、体重1kgあたり1日${kcal}です。`,
    ),
};

/** ごはんと体重をまたぐハイライト */
export const FEEDING_WEIGHT_HIGHLIGHTS = defineHighlightSet<FeedingWeightInput>(
  ({ feedingMonths, weightRecords }) => {
    const weight = toWeightInput(weightRecords);
    return weight && { feedingMonths, weight };
  },
  [caloriesPerKilogram],
);
