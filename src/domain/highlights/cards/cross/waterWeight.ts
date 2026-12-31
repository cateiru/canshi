import { defineHighlightSet, type HighlightCard } from "../../definition";
import { formatMilliliters } from "../../labels";
import type { MonthlyAverage } from "../../sources";
import { toWeightInput, type WeightInput } from "../weight/weights";
import { perKilogramContent } from "./perKilogram";

type WaterWeightInput = {
  waterMonths: readonly MonthlyAverage[];
  weight: WeightInput;
};

/** 体重 1kg あたりの、1 日に飲んだ量 */
const intakePerKilogram: HighlightCard<WaterWeightInput> = {
  kind: "waterWeightIntakePerKilogram",
  group: "habit",
  recordTypes: ["water", "weight"],
  evaluate: ({ waterMonths, weight }, { today }) =>
    perKilogramContent(
      waterMonths,
      weight,
      today,
      formatMilliliters,
      (milliliters) => `体重1kgあたり、1日${milliliters}飲んでいます。`,
    ),
};

/** 水と体重をまたぐハイライト */
export const WATER_WEIGHT_HIGHLIGHTS = defineHighlightSet<WaterWeightInput>(
  ({ waterMonths, weightRecords }) => {
    const weight = toWeightInput(weightRecords);
    return weight && { waterMonths, weight };
  },
  [intakePerKilogram],
);
