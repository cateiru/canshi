import { SHED_AMOUNT_LABEL } from "@/domain/brushing-records/labels";
import {
  addDays,
  diffDays,
  getNaiveLocalDateParts,
  localDateKey,
} from "@/domain/notifications/rules/localDate";
import {
  daysInPeriod,
  distinctDays,
  isInPeriod,
  type Period,
  recentPeriod,
} from "../../calculations";
import { countSquaresChart } from "../../countSquares";
import { defineHighlightSet, type HighlightCard } from "../../definition";
import { formatCount } from "../../labels";

/** ブラッシングと嘔吐を数える日数。きょうを含む */
const RECENT_DAYS = 90;
/** 同じ期間に要る、ブラッシングの回数 */
const MIN_BRUSHING_COUNT = 3;
/** 同じ期間に要る、嘔吐の回数 */
const MIN_VOMIT_COUNT = 3;
/** 抜け毛が「多い」日のあとの嘔吐とみなす日数 */
const SOON_DAYS = 3;
/** 抜け毛が「多い」日のあとに多いと伝えるのに要る、嘔吐に占める割合 */
const MIN_SOON_SHARE = 0.5;
/** 「「多い」日のあと3日以内」の日が期間に占める割合の上限。これより多いと、どの嘔吐もたいてい当てはまる */
const MAX_SOON_DAY_SHARE = 0.5;

type BrushingVomitInput = {
  /** 期間の中の嘔吐の日時。古い順 */
  vomitAts: readonly Date[];
  /** 抜け毛が「多い」ブラッシングの日時。期間より前のものも含む */
  heavyAts: readonly Date[];
  period: Period;
};

/** 嘔吐の半分以上が、抜け毛の「多い」日のすぐあとだった */
const vomitAfterHeavyShedding: HighlightCard<BrushingVomitInput> = {
  kind: "brushingVomitAfterHeavyShedding",
  group: "habit",
  recordTypes: ["brushing", "vomit"],
  evaluate({ vomitAts, heavyAts, period }) {
    const soonCount = vomitAts.filter((at) =>
      heavyAts.some((heavyAt) => isSoonAfter(at, heavyAt)),
    ).length;
    if (
      soonCount < vomitAts.length * MIN_SOON_SHARE ||
      countSoonDays(heavyAts, period) > RECENT_DAYS * MAX_SOON_DAY_SHARE
    ) {
      return null;
    }
    const days = formatCount(SOON_DAYS, "日");
    const soon = formatCount(soonCount, "回");
    const otherCount = vomitAts.length - soonCount;
    return {
      recordedAt: vomitAts[vomitAts.length - 1],
      text: `抜け毛が「${SHED_AMOUNT_LABEL.more}」日のあと${days}以内に、嘔吐が${soon}ありました。`,
      chart: countSquaresChart(
        soonCount,
        otherCount,
        [
          `塗りは${days}以内の嘔吐 ${soon}`,
          ...(otherCount > 0
            ? [`枠はそれ以外の嘔吐 ${formatCount(otherCount, "回")}`]
            : []),
        ].join("、"),
      ),
    };
  },
};

/** ブラッシングと嘔吐をまたぐハイライト */
export const BRUSHING_VOMIT_HIGHLIGHTS = defineHighlightSet<BrushingVomitInput>(
  ({ brushingRecords, vomitRecords }, { today }) => {
    const period = recentPeriod(today, RECENT_DAYS);
    const vomitAts = vomitRecords
      .map(({ occurredAt }) => occurredAt)
      .filter((at) => isInPeriod(at, period));
    const brushingCount = brushingRecords.filter(({ performedAt }) =>
      isInPeriod(performedAt, period),
    ).length;
    return vomitAts.length >= MIN_VOMIT_COUNT &&
      brushingCount >= MIN_BRUSHING_COUNT
      ? {
          vomitAts,
          heavyAts: brushingRecords
            .filter(({ shedAmount }) => shedAmount === "more")
            .map(({ performedAt }) => performedAt),
          period,
        }
      : null;
  },
  [vomitAfterHeavyShedding],
);

/** ブラッシングのあと、`SOON_DAYS` 日後の終わりまでの嘔吐か。同じ日の、ブラッシングより前の嘔吐は含まない */
function isSoonAfter(vomitAt: Date, brushedAt: Date): boolean {
  return (
    brushedAt <= vomitAt &&
    diffDays(
      getNaiveLocalDateParts(vomitAt),
      getNaiveLocalDateParts(brushedAt),
    ) <= SOON_DAYS
  );
}

/** 期間の中の、抜け毛が「多い」日か、そのあと `SOON_DAYS` 日以内の日の数 */
function countSoonDays(heavyAts: readonly Date[], period: Period): number {
  const soonDays = new Set(
    distinctDays(heavyAts)
      .flatMap((day) =>
        daysInPeriod({ from: day, to: addDays(day, SOON_DAYS) }),
      )
      .map(localDateKey),
  );
  return daysInPeriod(period).filter((day) => soonDays.has(localDateKey(day)))
    .length;
}
