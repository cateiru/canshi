import {
  compareLocalDate,
  diffDays,
  type LocalDate,
} from "@/domain/notifications/rules/localDate";
import { daysBar } from "../../bars";
import {
  distinctDays,
  latestOf,
  recentPeriod,
  USUAL_INTERVAL_COUNT,
} from "../../calculations";
import { countSquaresChart } from "../../countSquares";
import { defineHighlightSet, type HighlightCard } from "../../definition";
import { formatCount } from "../../labels";
import {
  CLEANING_RECORD_DAYS,
  type HighlightCleaningTarget,
} from "../../sources";
import { dueDayAfter, restDaysAfter } from "./targets";

/** 設定より間隔が長いと伝えるのに要る、記録のある日の数 */
const MIN_INTERVAL_DAYS = 5;
/** 同じく、設定との差の日数 */
const MIN_EXCEEDED_DAYS = 1;
/** 予定日までにできた回数を伝えるのに要る、30 日の回数 */
const MIN_COUNTED = 5;

/** 記録のある掃除対象 */
type RecordedTarget = HighlightCleaningTarget & {
  latestAt: Date;
  /** 掃除した日。古い順で、1 つ以上ある。同じ日に何度か記録しても、1 回とみなす */
  days: readonly LocalDate[];
};
type RecordedTargets = readonly RecordedTarget[];

/** 掃除の間隔が、設定した頻度より長い */
const intervalExceeded: HighlightCard<RecordedTargets> = {
  kind: "cleaningIntervalExceeded",
  group: "difference",
  recordTypes: ["cleaning"],
  evaluate(targets, { today }) {
    const [longest] = targets
      .flatMap((target) => compareInterval(target, today) ?? [])
      .toSorted((a, b) => b.exceededDays - a.exceededDays);
    if (!longest) {
      return null;
    }
    const { target, actualDays, plannedDays } = longest;
    return {
      recordedAt: target.latestAt,
      text: `「${target.name}」は、設定より${formatCount(actualDays - plannedDays, "日")}長めの間隔です。`,
      chart: {
        type: "comparison",
        groups: [
          {
            title: null,
            bars: [
              daysBar("実際", actualDays, true),
              daysBar("設定", plannedDays, false),
            ],
          },
        ],
        // 月ごとの頻度は日数に直して比べるため、設定した値も添える
        note:
          target.frequencyUnit === "months"
            ? `設定は${formatCount(target.frequencyValue, "ヶ月")}ごと`
            : null,
      },
    };
  },
};

/** 30 日の掃除のうち、何回を予定日までにできたか */
const onTimeCount: HighlightCard<RecordedTargets> = {
  kind: "cleaningOnTimeCount",
  group: "habit",
  recordTypes: ["cleaning"],
  evaluate(targets, { today }) {
    const { from } = recentPeriod(today, CLEANING_RECORD_DAYS);
    const cleanings = targets.flatMap((target) =>
      // はじめての掃除には予定日がないため、2 回目から数える
      target.days
        .slice(1)
        .map((day, index) => ({
          day,
          latestAt: target.latestAt,
          isOnTime:
            compareLocalDate(day, dueDayAfter(target, target.days[index])) <= 0,
        }))
        .filter(({ day }) => compareLocalDate(day, from) >= 0),
    );
    const onTime = cleanings.filter(({ isOnTime }) => isOnTime).length;
    if (cleanings.length < MIN_COUNTED || onTime === 0) {
      return null;
    }
    const late = cleanings.length - onTime;
    const total = formatCount(cleanings.length, "回");
    const onTimeText = formatCount(onTime, "回");
    return {
      recordedAt: latestOf(cleanings.map(({ latestAt }) => latestAt)),
      text:
        late === 0
          ? `この${formatCount(CLEANING_RECORD_DAYS, "日")}は、${total}すべて予定日までにできました。`
          : `この${formatCount(CLEANING_RECORD_DAYS, "日")}は、${total}のうち${onTimeText}が予定日までにできました。`,
      chart: countSquaresChart(
        onTime,
        late,
        late === 0
          ? `予定日まで ${onTimeText}`
          : `塗りは予定日まで ${onTimeText}、枠は過ぎてから ${formatCount(late, "回")}`,
      ),
    };
  },
};

/** 掃除のハイライトのうち、これまでの間隔と、予定日までにできたかを伝えるもの */
export const CLEANING_HABIT_HIGHLIGHTS = defineHighlightSet<RecordedTargets>(
  ({ cleaningTargets }) => {
    const targets = cleaningTargets.flatMap((target) => {
      const latestAt = target.performedAts.at(-1);
      return latestAt
        ? { ...target, latestAt, days: distinctDays(target.performedAts) }
        : [];
    });
    return targets.length > 0 ? targets : null;
  },
  [intervalExceeded, onTimeCount],
);

/**
 * ふだんの間隔を、設定した頻度と比べる。設定より 1 日以上長くなければ null。
 *
 * 月ごとの頻度は、月によって日数が違う。同じ間隔どうしを比べるよう、間隔ごとに予定日までの日数を求めて平均する。
 * 差は丸める前の値で確かめる。1 日以上あれば、それぞれを丸めた後の差も必ず 1 日以上になる
 */
function compareInterval(target: RecordedTarget, today: LocalDate) {
  const { days } = target;
  const lastDay = days[days.length - 1];
  if (
    days.length < MIN_INTERVAL_DAYS ||
    restDaysAfter(target, lastDay, today) === null
  ) {
    return null;
  }
  const recentDays = days.slice(-(USUAL_INTERVAL_COUNT + 1));
  const count = recentDays.length - 1;
  const actualTotal = diffDays(lastDay, recentDays[0]);
  const plannedTotal = recentDays
    .slice(0, -1)
    .reduce((sum, day) => sum + diffDays(dueDayAfter(target, day), day), 0);
  // 割った後の値で比べると、小数の誤差で、ちょうど 1 日の差を見落とすことがある
  if (actualTotal - plannedTotal < MIN_EXCEEDED_DAYS * count) {
    return null;
  }
  return {
    target,
    actualDays: Math.round(actualTotal / count),
    plannedDays: Math.round(plannedTotal / count),
    exceededDays: (actualTotal - plannedTotal) / count,
  };
}
