import { addDays } from "@/domain/notifications/rules/localDate";
import { SUBJECTIVE_AMOUNT_LABEL } from "@/domain/water-records/labels";
import {
  isInPeriod,
  markDays,
  type Period,
  recentPeriod,
} from "../../calculations";
import type { HighlightChartValue } from "../../charts";
import { defineHighlightSet, type HighlightCard } from "../../definition";
import { formatCount } from "../../labels";
import type { HighlightWaterRecord } from "../../sources";
import { DAYS_PER_WEEK } from "../../weeklyAmounts";

/** いつも通りではない量が続いたと伝えるのに要る、記録の数 */
const MIN_UNUSUAL_RECORDS = 3;
/** 水を替えていると伝えるのに要る日の数 */
const MIN_CHANGED_DAYS = 5;
/** こぼれたと伝えるのに要る、記録の数 */
const MIN_SPILL_RECORDS = 2;

type CareInput = {
  /** きのうで終わる 7 日。途中のきょうを入れると、毎日していることが、まだの日に見えるため数えない */
  week: Period;
  /** `week` の記録。古い順で、1 つ以上ある */
  records: readonly HighlightWaterRecord[];
};

/** 見た目の量が「多い」「少ない」の記録が多い */
const unusualAmount: HighlightCard<CareInput> = {
  kind: "waterUnusualAmount",
  group: "difference",
  recordTypes: ["water"],
  evaluate({ records }) {
    const unusual = records.filter(
      ({ subjectiveAmount }) =>
        subjectiveAmount !== null && subjectiveAmount !== "usual",
    );
    if (unusual.length < MIN_UNUSUAL_RECORDS) {
      return null;
    }
    const barsOf = (amounts: ("more" | "less" | "usual")[]) =>
      amounts.flatMap((amount): HighlightChartValue[] => {
        const count = records.filter(
          ({ subjectiveAmount }) => subjectiveAmount === amount,
        ).length;
        return count === 0
          ? []
          : [
              {
                label: SUBJECTIVE_AMOUNT_LABEL[amount],
                value: count,
                valueText: formatCount(count, "回"),
                isEmphasized: amount !== "usual",
              },
            ];
      });
    const unusualBars = barsOf(["more", "less"]);
    return {
      recordedAt: unusual[unusual.length - 1].occurredAt,
      text: `${unusualBars.map(({ label }) => `「${label}」`).join("")}と感じた記録が、この7日で${formatCount(unusual.length, "回")}ありました。`,
      chart: {
        type: "share",
        segments: [...unusualBars, ...barsOf(["usual"])],
      },
    };
  },
};

/** ほとんど毎日、水を替えている */
const waterChanged: HighlightCard<CareInput> = {
  kind: "waterChanged",
  group: "habit",
  recordTypes: ["water"],
  evaluate({ week, records }) {
    const changed = records.filter(({ wasWaterChanged }) => wasWaterChanged);
    const days = markDays(week, occurredAtsOf(changed));
    const changedDays = days.filter(({ isMarked }) => isMarked).length;
    if (changedDays < MIN_CHANGED_DAYS) {
      return null;
    }
    return {
      recordedAt: changed[changed.length - 1].occurredAt,
      text:
        changedDays === days.length
          ? "この7日は、毎日水を替えています。"
          : `この7日のうち、${formatCount(changedDays, "日")}は水を替えています。`,
      chart: { type: "weekday", days, mark: "check" },
    };
  },
};

/** 何度かこぼれていて、推定した飲んだ量に、こぼれた分も入っている */
const spill: HighlightCard<CareInput> = {
  kind: "waterSpill",
  group: "habit",
  recordTypes: ["water"],
  evaluate({ week, records }) {
    const spilled = records.filter(({ hasSpill }) => hasSpill);
    if (
      spilled.length < MIN_SPILL_RECORDS ||
      // 残量がなければ飲んだ量を求めないため、多めに出ることもない
      spilled.every(({ estimatedIntakeMl }) => estimatedIntakeMl === null)
    ) {
      return null;
    }
    return {
      recordedAt: spilled[spilled.length - 1].occurredAt,
      text: `こぼれた記録が${formatCount(spilled.length, "回")}あり、飲んだ量が多めに出ています。`,
      chart: {
        type: "weekday",
        days: markDays(week, occurredAtsOf(spilled)),
        mark: "fill",
      },
    };
  },
};

/** 水のハイライトのうち、7 日の、量のほかの項目から決めるもの */
export const WATER_CARE_HIGHLIGHTS = defineHighlightSet<CareInput>(
  ({ waterRecords }, { today }) => {
    const week = recentPeriod(addDays(today, -1), DAYS_PER_WEEK);
    const records = waterRecords.filter(({ occurredAt }) =>
      isInPeriod(occurredAt, week),
    );
    return records.length === 0 ? null : { week, records };
  },
  [unusualAmount, waterChanged, spill],
);

function occurredAtsOf(records: readonly HighlightWaterRecord[]): Date[] {
  return records.map(({ occurredAt }) => occurredAt);
}
