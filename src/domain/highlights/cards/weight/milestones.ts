import {
  addDays,
  compareLocalDate,
  diffDays,
  parseDateOnly,
} from "@/domain/notifications/rules/localDate";
import { weightMeasurementDueDate } from "@/domain/notifications/rules/weightMeasurement";
import { isInPeriod } from "../../calculations";
import { defineHighlightSet, type HighlightCard } from "../../definition";
import { formatCount } from "../../labels";
import type { HighlightSources } from "../../sources";
import {
  isRecent,
  isUnderOneYear,
  toWeightInput,
  type WeightInput,
  weightLineChart,
} from "./weights";

type MilestoneInput = WeightInput & {
  settings: HighlightSources["notificationSettings"];
};

/** お迎えのときの体重とみなす、お迎えからの日数 */
const ADOPTION_DAYS = 30;
/** 育ったことを伝える、お迎えのときからの倍率 */
const MIN_GROWTH_RATIO = 2;

/** お迎えのときの、何倍の体重になったか。1 歳になるまで伝える */
const growthSinceAdoption: HighlightCard<MilestoneInput> = {
  kind: "weightGrowthSinceAdoption",
  group: "milestone",
  recordTypes: ["weight"],
  evaluate({ days, latest }, { cat, today }) {
    if (
      !cat.adoptedAt ||
      !isUnderOneYear(cat.birthDate, today) ||
      !isRecent(latest, today)
    ) {
      return null;
    }
    const adopted = parseDateOnly(cat.adoptedAt);
    const from = days.findIndex(({ at }) =>
      isInPeriod(at, { from: adopted, to: addDays(adopted, ADOPTION_DAYS) }),
    );
    if (from === -1) {
      return null;
    }
    // まだなっていない倍率を伝えないよう、小数第 1 位に切り捨てる
    const ratio = Math.floor((latest.grams * 10) / days[from].grams) / 10;
    if (ratio < MIN_GROWTH_RATIO) {
      return null;
    }
    return {
      recordedAt: latest.at,
      text: `お迎えのときから、${ratio}倍の体重になりました。`,
      chart: weightLineChart(days.slice(from), "お迎え", "いま"),
    };
  },
};

/** 前回から、通知の設定の「体重測定のお願い」の期間がたった */
const measurementElapsed: HighlightCard<MilestoneInput> = {
  kind: "weightMeasurementElapsed",
  group: "milestone",
  recordTypes: ["weight"],
  evaluate({ latest, settings }, { today }) {
    const { isEnabled, days } = settings.weightMeasurement;
    if (
      !isEnabled ||
      compareLocalDate(today, weightMeasurementDueDate(latest.at, days)) < 0
    ) {
      return null;
    }
    return {
      recordedAt: latest.at,
      text: `前回の測定から、${formatCount(diffDays(today, latest.day), "日")}たちました。`,
      chart: null,
    };
  },
};

/** 体重のハイライトのうち、お迎えからの成長と、次の測定を伝えるもの */
export const WEIGHT_MILESTONE_HIGHLIGHTS = defineHighlightSet<MilestoneInput>(
  ({ weightRecords, notificationSettings }) => {
    const input = toWeightInput(weightRecords);
    return input && { ...input, settings: notificationSettings };
  },
  [growthSinceAdoption, measurementElapsed],
);
