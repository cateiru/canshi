import {
  addMonths,
  compareLocalDate,
} from "@/domain/notifications/rules/localDate";
import { differenceRatio, isInPeriod } from "../../calculations";
import { defineHighlightSet, type HighlightCard } from "../../definition";
import { formatKilograms } from "../../labels";
import { toWeightInput, type WeightInput, weightLineChart } from "./weights";

/** 同じくらいの体重とみなす、いちばん軽いときからの幅 */
const MAX_RANGE_RATIO = 0.03;
/** 文と背景の幅の刻み（g） */
const STEP_GRAMS = 100;

/** この 3 か月の体重が、せまい幅に収まっている */
const stableRange: HighlightCard<WeightInput> = {
  kind: "weightStableRange",
  group: "habit",
  recordTypes: ["weight"],
  evaluate(input, { today }) {
    const period = { from: addMonths(today, -3), to: today };
    const days = input.days.filter(({ at }) => isInPeriod(at, period));
    const [first] = days;
    if (
      days.length < 3 ||
      // 数日のあいだに続けて量っただけで「この3ヶ月」と言わないよう、はじめと終わりの 1 か月に記録を求める
      compareLocalDate(first.day, addMonths(today, -2)) > 0 ||
      compareLocalDate(input.latest.day, addMonths(today, -1)) < 0
    ) {
      return null;
    }
    const grams = input.weights
      .filter(({ at }) => isInPeriod(at, period))
      .map((weight) => weight.grams);
    const min = Math.min(...grams);
    const max = Math.max(...grams);
    if ((differenceRatio(max, min) ?? 0) > MAX_RANGE_RATIO) {
      return null;
    }
    // どの記録も幅の中に入るよう、外側に丸める
    const from = (Math.floor(min / STEP_GRAMS) * STEP_GRAMS) / 1000;
    const to = (Math.ceil(max / STEP_GRAMS) * STEP_GRAMS) / 1000;
    return {
      recordedAt: input.latest.at,
      text:
        min === max
          ? `この3ヶ月は、${formatKilograms(min)}のままです。`
          : `この3ヶ月は、${from.toFixed(1)}〜${to.toFixed(1)}kgのあいだです。`,
      chart: weightLineChart(
        days,
        `${first.day.month}月`,
        `${input.latest.day.month}月`,
        min === max ? null : { min: from, max: to },
      ),
    };
  },
};

/** 体重のハイライトのうち、変わらずに続いていることを伝えるもの */
export const WEIGHT_STABLE_HIGHLIGHTS = defineHighlightSet<WeightInput>(
  ({ weightRecords }) => toWeightInput(weightRecords),
  [stableRange],
);
