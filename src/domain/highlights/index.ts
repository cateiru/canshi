import type { Cat } from "@/db/schema";
import { getNaiveLocalDateParts } from "@/domain/notifications/rules/localDate";
import { ADOPTION_HIGHLIGHTS } from "./cards/adoption";
import { BIRTHDAY_HIGHLIGHTS } from "./cards/birthday";
import { BRUSHING_ALERT_HIGHLIGHTS } from "./cards/brushing/alerts";
import { BRUSHING_HABIT_HIGHLIGHTS } from "./cards/brushing/habits";
import { CLEANING_HABIT_HIGHLIGHTS } from "./cards/cleaning/habits";
import { CLEANING_SCHEDULE_HIGHLIGHTS } from "./cards/cleaning/schedule";
import { BRUSHING_VOMIT_HIGHLIGHTS } from "./cards/cross/brushingVomit";
import { FEEDING_POOP_HIGHLIGHTS } from "./cards/cross/feedingPoop";
import { FEEDING_WATER_HIGHLIGHTS } from "./cards/cross/feedingWater";
import { FEEDING_WEIGHT_HIGHLIGHTS } from "./cards/cross/feedingWeight";
import { HOSPITAL_VISIT_VOMIT_HIGHLIGHTS } from "./cards/cross/hospitalVisitVomit";
import { MEDICATION_SYMPTOM_HIGHLIGHTS } from "./cards/cross/medicationSymptom";
import { SYMPTOM_FEEDING_HIGHLIGHTS } from "./cards/cross/symptomFeeding";
import { VOMIT_FEEDING_HIGHLIGHTS } from "./cards/cross/vomitFeeding";
import { WATER_WEIGHT_HIGHLIGHTS } from "./cards/cross/waterWeight";
import { EXPENSE_COMPARISON_HIGHLIGHTS } from "./cards/expense/comparisons";
import { EXPENSE_TREND_HIGHLIGHTS } from "./cards/expense/trends";
import { FEEDING_AMOUNT_HIGHLIGHTS } from "./cards/feeding/amounts";
import { FEEDING_CALORIE_HIGHLIGHTS } from "./cards/feeding/calories";
import { FEEDING_FOOD_PRODUCT_HIGHLIGHTS } from "./cards/feeding/foodProducts";
import { FEEDING_FOOD_TREND_HIGHLIGHTS } from "./cards/feeding/foodTrends";
import { FEEDING_MEAL_TIME_HIGHLIGHTS } from "./cards/feeding/mealTimes";
import { FEEDING_MONTH_HIGHLIGHTS } from "./cards/feeding/months";
import { FEEDING_SCHEDULE_HIGHLIGHTS } from "./cards/feeding/schedules";
import { HOSPITAL_VISIT_SCHEDULE_HIGHLIGHTS } from "./cards/hospitalVisit/schedule";
import { HOSPITAL_VISIT_TREND_HIGHLIGHTS } from "./cards/hospitalVisit/trends";
import { MEDICATION_DOSE_HIGHLIGHTS } from "./cards/medication/doses";
import { MEDICATION_PERIOD_HIGHLIGHTS } from "./cards/medication/periods";
import { MEMO_HIGHLIGHTS } from "./cards/memo";
import { MEMORIAL_HIGHLIGHTS } from "./cards/memorial";
import { POOP_ALERT_HIGHLIGHTS } from "./cards/poop/alerts";
import { POOP_CONSISTENCY_HIGHLIGHTS } from "./cards/poop/consistency";
import { POOP_COUNT_HIGHLIGHTS } from "./cards/poop/counts";
import { POOP_TIME_HIGHLIGHTS } from "./cards/poop/times";
import { RECORD_HIGHLIGHTS } from "./cards/records";
import { SHAMPOO_HIGHLIGHTS } from "./cards/shampoo";
import { SYMPTOM_CHANGE_HIGHLIGHTS } from "./cards/symptom/changes";
import { SYMPTOM_CURRENT_HIGHLIGHTS } from "./cards/symptom/current";
import { VOMIT_RECENT_HIGHLIGHTS } from "./cards/vomit/recent";
import { VOMIT_TREND_HIGHLIGHTS } from "./cards/vomit/trends";
import { WATER_CARE_HIGHLIGHTS } from "./cards/water/care";
import { WATER_INTAKE_HIGHLIGHTS } from "./cards/water/intake";
import { WATER_MONTH_HIGHLIGHTS } from "./cards/water/months";
import { WEIGHT_BCS_HIGHLIGHTS } from "./cards/weight/bcs";
import { WEIGHT_CHANGE_HIGHLIGHTS } from "./cards/weight/changes";
import { WEIGHT_MILESTONE_HIGHLIGHTS } from "./cards/weight/milestones";
import { WEIGHT_STABLE_HIGHLIGHTS } from "./cards/weight/stableRange";
import { createHighlightClock } from "./clock";
import type { HighlightErrorHandler, HighlightSet } from "./definition";
import {
  arrangeHighlights,
  type ShownHighlight,
  toShownHighlight,
} from "./highlight";
import type { HighlightSources } from "./sources";

/** すべてのカードの組。同じ順位のカードは、この順に並ぶ */
export const HIGHLIGHT_SETS: readonly HighlightSet[] = [
  FEEDING_SCHEDULE_HIGHLIGHTS,
  FEEDING_FOOD_PRODUCT_HIGHLIGHTS,
  FEEDING_CALORIE_HIGHLIGHTS,
  FEEDING_FOOD_TREND_HIGHLIGHTS,
  FEEDING_MEAL_TIME_HIGHLIGHTS,
  FEEDING_AMOUNT_HIGHLIGHTS,
  FEEDING_MONTH_HIGHLIGHTS,
  POOP_ALERT_HIGHLIGHTS,
  POOP_CONSISTENCY_HIGHLIGHTS,
  POOP_COUNT_HIGHLIGHTS,
  POOP_TIME_HIGHLIGHTS,
  WATER_INTAKE_HIGHLIGHTS,
  WATER_CARE_HIGHLIGHTS,
  WATER_MONTH_HIGHLIGHTS,
  WEIGHT_CHANGE_HIGHLIGHTS,
  WEIGHT_BCS_HIGHLIGHTS,
  WEIGHT_STABLE_HIGHLIGHTS,
  WEIGHT_MILESTONE_HIGHLIGHTS,
  VOMIT_RECENT_HIGHLIGHTS,
  VOMIT_TREND_HIGHLIGHTS,
  SYMPTOM_CURRENT_HIGHLIGHTS,
  SYMPTOM_CHANGE_HIGHLIGHTS,
  MEDICATION_DOSE_HIGHLIGHTS,
  MEDICATION_PERIOD_HIGHLIGHTS,
  HOSPITAL_VISIT_SCHEDULE_HIGHLIGHTS,
  HOSPITAL_VISIT_TREND_HIGHLIGHTS,
  BRUSHING_ALERT_HIGHLIGHTS,
  BRUSHING_HABIT_HIGHLIGHTS,
  SHAMPOO_HIGHLIGHTS,
  CLEANING_SCHEDULE_HIGHLIGHTS,
  CLEANING_HABIT_HIGHLIGHTS,
  EXPENSE_COMPARISON_HIGHLIGHTS,
  EXPENSE_TREND_HIGHLIGHTS,
  MEMO_HIGHLIGHTS,
  BIRTHDAY_HIGHLIGHTS,
  ADOPTION_HIGHLIGHTS,
  RECORD_HIGHLIGHTS,
  MEMORIAL_HIGHLIGHTS,
  VOMIT_FEEDING_HIGHLIGHTS,
  FEEDING_POOP_HIGHLIGHTS,
  SYMPTOM_FEEDING_HIGHLIGHTS,
  FEEDING_WEIGHT_HIGHLIGHTS,
  MEDICATION_SYMPTOM_HIGHLIGHTS,
  HOSPITAL_VISIT_VOMIT_HIGHLIGHTS,
  FEEDING_WATER_HIGHLIGHTS,
  WATER_WEIGHT_HIGHLIGHTS,
  BRUSHING_VOMIT_HIGHLIGHTS,
];

/**
 * 猫のハイライトを、見せたい順にすべて返す。出す条件を満たすものがなければ空になる。同じことを伝えるカードは省く。
 * `now` は記録の日時と同じ naive UTC（`getNaiveUtcNow`）で渡す。求められなかったカードは、
 * `onError` に渡して飛ばす。`validUntil` は、記録が変わらなくても中身が変わる日時（naive UTC）
 */
export function evaluateHighlights(
  cat: Cat,
  sources: HighlightSources,
  now: Date,
  onError: HighlightErrorHandler,
): { highlights: ShownHighlight[]; validUntil: Date } {
  const clock = createHighlightClock(now);
  const context = { cat, today: getNaiveLocalDateParts(now), clock };
  const highlights = arrangeHighlights(
    HIGHLIGHT_SETS.flatMap(({ evaluate }) =>
      evaluate(sources, context, onError),
    ),
  );
  return {
    highlights: highlights.map(toShownHighlight),
    validUntil: clock.validUntil(),
  };
}
