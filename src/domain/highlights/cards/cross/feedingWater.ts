import {
  addDays,
  getNaiveLocalDateParts,
  localDateKey,
} from "@/domain/notifications/rules/localDate";
import { pairComparisonChart } from "../../bars";
import {
  daysInPeriod,
  isChangedBy,
  latestOf,
  recentPeriod,
} from "../../calculations";
import { defineHighlightSet, type HighlightCard } from "../../definition";
import { formatMilliliters } from "../../labels";
import { WATER_RECORD_DAYS } from "../../sources";
import {
  averageAmount,
  describeDifference,
  MIN_RECORDED_DAYS,
} from "../../weeklyAmounts";
import { isEaten } from "../feeding/dailyTotals";
import { toDailyTotals, type WaterDay } from "../water/dailyTotals";

/** 違いを伝えるのに要る、飲んだ量の差の割合。水の、先週との比較に合わせる */
const MIN_DIFFERENCE_RATIO = 0.1;

type FeedingWaterInput = {
  /** ウェットフードを食べた日の、飲んだ量 */
  wetDays: readonly WaterDay[];
  /** ドライフードだけを食べた日の、飲んだ量 */
  dryDays: readonly WaterDay[];
};

/** ウェットフードの日と、ドライフードだけの日で、飲んだ量が違う */
const wetFoodIntake: HighlightCard<FeedingWaterInput> = {
  kind: "feedingWaterWetFoodIntake",
  group: "habit",
  recordTypes: ["feeding", "water"],
  evaluate({ wetDays, dryDays }) {
    if (
      wetDays.length < MIN_RECORDED_DAYS ||
      dryDays.length < MIN_RECORDED_DAYS
    ) {
      return null;
    }
    const averageOf = (days: readonly WaterDay[]) =>
      averageAmount(days.map(({ intakeMl }) => intakeMl));
    const wet = averageOf(wetDays);
    const dry = averageOf(dryDays);
    if (!isChangedBy(MIN_DIFFERENCE_RATIO, wet, dry)) {
      return null;
    }
    return {
      recordedAt: latestOf(
        [...wetDays, ...dryDays].map(({ latestAt }) => latestAt),
      ),
      text: `ウェットフードの日は、水を${describeDifference(wet, dry, formatMilliliters)}に飲んでいます。`,
      chart: pairComparisonChart(
        ["ウェット", wet],
        ["ドライだけ", dry],
        formatMilliliters,
      ),
    };
  },
};

/** ごはんと水をまたぐハイライト。途中のきょうは、どちらの記録もそろっていないため使わない */
export const FEEDING_WATER_HIGHLIGHTS = defineHighlightSet<FeedingWaterInput>(
  ({ feedingRecords, waterRecords }, { today }) => {
    const waterDays = toDailyTotals(waterRecords);
    const feedingsByDay = Map.groupBy(feedingRecords, ({ occurredAt }) =>
      localDateKey(getNaiveLocalDateParts(occurredAt)),
    );
    const wetDays: WaterDay[] = [];
    const dryDays: WaterDay[] = [];
    const period = recentPeriod(addDays(today, -1), WATER_RECORD_DAYS - 1);
    for (const day of daysInPeriod(period).map(localDateKey)) {
      const water = waterDays.get(day);
      const textures = new Set(
        (feedingsByDay.get(day) ?? [])
          .flatMap(({ items }) => items)
          .filter(isEaten)
          .map(({ textureType }) => textureType),
      );
      // こぼれた分だけ多く出る日と、水分の多いスープの日は、ごはんの違いを比べられない
      if (!water || water.hasSpill || textures.has("soup")) {
        continue;
      }
      if (textures.has("wet")) {
        wetDays.push(water);
      } else if (textures.has("dry")) {
        dryDays.push(water);
      }
    }
    return { wetDays, dryDays };
  },
  [wetFoodIntake],
);
