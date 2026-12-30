import {
  addMonths,
  compareLocalDate,
  diffDays,
  getNaiveLocalDateParts,
  type LocalDate,
} from "@/domain/notifications/rules/localDate";
import {
  BCS_LABEL,
  type BodyConditionScore,
  isBodyConditionScore,
} from "@/domain/weight-records/labels";
import { defineHighlightSet, type HighlightCard } from "../../definition";
import {
  describeMonths,
  findClosest,
  isRecent,
  lastOfEachDay,
} from "./weights";

type BcsRecord = { at: Date; day: LocalDate; score: BodyConditionScore };

type BcsInput = {
  /** BCS を入力した日の、最後の BCS。古い順 */
  days: readonly BcsRecord[];
  latest: BcsRecord;
};

/** BCS が変わったことを伝える日数 */
const CHANGED_SHOWN_DAYS = 7;

/** 前回と違う BCS になった */
const changed: HighlightCard<BcsInput> = {
  kind: "weightBcsChanged",
  group: "attention",
  recordTypes: ["weight"],
  evaluate({ days, latest }, { today }) {
    const previous = days.at(-2);
    if (
      !previous ||
      previous.score === latest.score ||
      diffDays(today, latest.day) >= CHANGED_SHOWN_DAYS
    ) {
      return null;
    }
    return {
      recordedAt: latest.at,
      text: `BCSが、${describeScore(previous)}から${describeScore(latest)}になりました。`,
      chart: {
        type: "bcs",
        score: latest.score,
        previousScore: previous.score,
        note: `点線が前回（${previous.score}）、塗りが今回（${latest.score}）`,
      },
    };
  },
};

/** 同じ BCS が続いている */
const steady: HighlightCard<BcsInput> = {
  kind: "weightBcsSteady",
  group: "habit",
  recordTypes: ["weight"],
  evaluate({ days, latest }, { today }) {
    const streak = days.slice(
      days.findLastIndex(({ score }) => score !== latest.score) + 1,
    );
    const from = findClosest(streak, addMonths(today, -6), {
      from: addMonths(today, -7),
      to: latest.day,
    });
    if (
      !from ||
      !isRecent(latest, today) ||
      streak.length - streak.indexOf(from) < 3 ||
      // 1 か月に満たないうちは、続いているとは言わない
      compareLocalDate(from.day, addMonths(today, -1)) > 0
    ) {
      return null;
    }
    const period = `この${describeMonths(from.day, today)}`;
    return {
      recordedAt: latest.at,
      text: `BCSは、${period}ずっと${describeScore(latest)}です。`,
      chart: {
        type: "bcs",
        score: latest.score,
        previousScore: null,
        note: `塗りが、${period}の記録`,
      },
    };
  },
};

/** 体重のハイライトのうち、BCS から決めるもの */
export const WEIGHT_BCS_HIGHLIGHTS = defineHighlightSet<BcsInput>(
  ({ weightRecords }) => {
    // BCS を入力していない記録が同じ日の後ろにあっても見落とさないよう、日ごとにまとめる前に除く
    const days = lastOfEachDay(
      weightRecords.flatMap(({ occurredAt, bcs }) =>
        isBodyConditionScore(bcs)
          ? {
              at: occurredAt,
              day: getNaiveLocalDateParts(occurredAt),
              score: bcs,
            }
          : [],
      ),
    );
    const latest = days.at(-1);
    return latest ? { days, latest } : null;
  },
  [changed, steady],
);

/** 「3（理想体重）」 */
function describeScore({ score }: BcsRecord): string {
  return `${score}（${BCS_LABEL[score]}）`;
}
