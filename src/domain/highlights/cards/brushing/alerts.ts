import type { BrushingShedAmount } from "@/db/schema";
import { SHED_AMOUNT_LABEL } from "@/domain/brushing-records/labels";
import {
  diffDays,
  getNaiveLocalDateParts,
} from "@/domain/notifications/rules/localDate";
import { countBar } from "../../bars";
import {
  distinctDays,
  isInPeriod,
  latestRun,
  recentPeriod,
} from "../../calculations";
import type { HighlightChartValue } from "../../charts";
import { defineHighlightSet, type HighlightCard } from "../../definition";
import { intervalExceededContent, usualDaysBetween } from "../../intervals";
import { recordedDaysContent } from "../../recordedDays";
import type { HighlightBrushingRecord } from "../../sources";

/** 皮ふ・毛玉・抜け毛を見る日数。きょうを含む */
const RECENT_DAYS = 30;
/** 毛玉があったと伝えるのに要る回数 */
const MIN_MATS_COUNT = 2;

/** 抜け毛の「多い」日が続いていると伝えるのに要る日数 */
const MIN_HEAVY_DAYS = 3;
/** 続いていることを、最後の記録から伝える日数。記録をやめた猫に出し続けない */
const HEAVY_SHOWN_DAYS = 14;

/** ふだんの間隔より長いと伝えるのに要る、記録のある日の数 */
const MIN_INTERVAL_DAYS = 5;
/** ふだんの間隔より長いと伝えるのに要る日数。毎日する猫で、1 日あいただけの日に出さない */
const MIN_EXCEEDED_DAYS = 2;
/** 同じく、ふだんの間隔に対する割合。間隔が長いほど、日にちのずれも大きいため */
const MIN_EXCEEDED_RATIO = 0.5;
/** ふだんの間隔より長いことを伝える日数。記録をやめた猫に出し続けない */
const EXCEEDED_SHOWN_DAYS = 30;

/** この 1 年の記録。古い順で、1 つ以上ある */
type BrushingRecords = readonly HighlightBrushingRecord[];

/** 皮ふに気になるところがあった */
const skinIssue: HighlightCard<BrushingRecords> = {
  kind: "brushingSkinIssue",
  group: "attention",
  recordTypes: ["brushing"],
  evaluate: (records, { today }) =>
    recordedDaysContent(
      "皮ふに気になるところ",
      performedAtsOf(records.filter(({ hasSkinIssue }) => hasSkinIssue)),
      today,
      RECENT_DAYS,
    ),
};

/** 毛玉が何度かあった */
const mats: HighlightCard<BrushingRecords> = {
  kind: "brushingMats",
  group: "attention",
  recordTypes: ["brushing"],
  evaluate: (records, { today }) =>
    recordedDaysContent(
      "毛玉",
      performedAtsOf(records.filter(({ hasMats }) => hasMats)),
      today,
      RECENT_DAYS,
      MIN_MATS_COUNT,
    ),
};

/** 抜け毛の「多い」日が続いている */
const heavyShedding: HighlightCard<BrushingRecords> = {
  kind: "brushingHeavyShedding",
  group: "difference",
  recordTypes: ["brushing"],
  evaluate(records, { today }) {
    const period = recentPeriod(today, RECENT_DAYS);
    // 抜け毛の量は、入力しないこともある。入力した記録だけを並べる
    const entered = records.filter(
      ({ performedAt, shedAmount }) =>
        shedAmount !== null && isInPeriod(performedAt, period),
    );
    const currentRun = latestRun(entered, isHeavy);
    if (
      !currentRun.some(isHeavy) ||
      distinctDays(performedAtsOf(currentRun)).length < MIN_HEAVY_DAYS
    ) {
      return null;
    }
    const latestAt = currentRun[currentRun.length - 1].performedAt;
    if (!isInPeriod(latestAt, recentPeriod(today, HEAVY_SHOWN_DAYS))) {
      return null;
    }
    const previousRun = latestRun(
      entered.slice(0, -currentRun.length),
      isHeavy,
    );
    return {
      recordedAt: latestAt,
      text: `抜け毛が「${SHED_AMOUNT_LABEL.more}」日が、続いています。`,
      chart: {
        type: "share",
        segments: [
          countBar(SHED_AMOUNT_LABEL.more, currentRun.length, true),
          ...toShedBars(previousRun),
        ],
      },
    };
  },
};

/** 前回から、ふだんの間隔より長くたっている */
const intervalExceeded: HighlightCard<BrushingRecords> = {
  kind: "brushingIntervalExceeded",
  group: "difference",
  recordTypes: ["brushing"],
  evaluate(records, { today }) {
    const ats = performedAtsOf(records);
    const days = distinctDays(ats);
    const usualDays = usualDaysBetween(days);
    if (days.length < MIN_INTERVAL_DAYS || usualDays === null) {
      return null;
    }
    const latestAt = ats[ats.length - 1];
    const elapsedDays = diffDays(today, getNaiveLocalDateParts(latestAt));
    const shownFrom =
      usualDays +
      Math.max(MIN_EXCEEDED_DAYS, Math.ceil(usualDays * MIN_EXCEEDED_RATIO));
    if (
      elapsedDays < shownFrom ||
      elapsedDays >= shownFrom + EXCEEDED_SHOWN_DAYS
    ) {
      return null;
    }
    return {
      recordedAt: latestAt,
      ...intervalExceededContent(elapsedDays, usualDays),
    };
  },
};

/** ブラッシングのハイライトのうち、最近気になったことと、いつもとの違いを伝えるもの */
export const BRUSHING_ALERT_HIGHLIGHTS = defineHighlightSet<BrushingRecords>(
  ({ brushingRecords }) =>
    brushingRecords.length > 0 ? brushingRecords : null,
  [skinIssue, mats, heavyShedding, intervalExceeded],
);

function performedAtsOf(records: BrushingRecords): Date[] {
  return records.map(({ performedAt }) => performedAt);
}

function isHeavy({ shedAmount }: HighlightBrushingRecord): boolean {
  return shedAmount === "more";
}

/** 「多い」以外の回数。いつもと比べやすいよう、「いつも通り」から並べる */
function toShedBars(records: BrushingRecords): HighlightChartValue[] {
  const amounts: BrushingShedAmount[] = ["usual", "less"];
  return amounts.flatMap((amount) => {
    const count = records.filter(
      ({ shedAmount }) => shedAmount === amount,
    ).length;
    return count > 0 ? countBar(SHED_AMOUNT_LABEL[amount], count, false) : [];
  });
}
