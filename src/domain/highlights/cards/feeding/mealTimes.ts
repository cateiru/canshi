import type { FeedingSchedule } from "@/db/schema";
import { mealLabelOf, mealNameOf } from "@/domain/feeding-schedules/mealName";
import {
  atLocalDate,
  type FeedingSlot,
  toFeedingSlots,
} from "@/domain/notifications/rules/feedingSchedule";
import {
  addDays,
  type LocalDate,
  localDateKey,
} from "@/domain/notifications/rules/localDate";
import {
  daysInPeriod,
  findDailyTimes,
  isInPeriod,
  type Period,
  recentPeriod,
} from "../../calculations";
import { defineHighlightSet, type HighlightCard } from "../../definition";
import { formatAroundTime, formatCount } from "../../labels";
import type { HighlightFeedingRecord } from "../../sources";
import {
  calorieShareChart,
  describeCalorieShare,
  toCalorieShares,
} from "./calorieShares";
import {
  groupKnownDays,
  isEaten,
  latestOf,
  MIN_RECORDED_DAYS,
} from "./dailyTotals";

const MS_PER_MINUTE = 60 * 1000;
const MINUTES_PER_DAY = 24 * 60;

/** ふだんの時刻を決めるのに使う日数。1 日 1 回でも、要る回数（`MIN_TIMED_RECORDS`）に届く長さにする */
const USUAL_TIME_DAYS = 14;
/** ふだんの時刻を決めるのに要る、記録の数 */
const MIN_TIMED_RECORDS = 14;

/** 「ほぼ半分ずつ」とみなす、いちばん多い時間と少ない時間の差（ポイント） */
const EVEN_PERCENT_DIFFERENCE = 10;

/** 時間どおりとみなす、「ごはんの時間」との差（分） */
const ON_TIME_MINUTES = 30;

type Slot = FeedingSlot<Pick<FeedingSchedule, "time">>;

type MealTimeInput = {
  records: readonly HighlightFeedingRecord[];
  /** 食べた日時。すべて残した記録は含まない */
  eatenAts: readonly Date[];
  /** 「ごはんの時間」と、その回の記録とみなす範囲。時刻の早い順。通知をオフにした時間も含む */
  slots: readonly Slot[];
  /** 途中のきょうは、まだ来ていない時間があるため数えない */
  yesterday: LocalDate;
  /** きのうで終わる 7 日 */
  week: Period;
};

/** 朝と夜のような、「ごはんの時間」ごとのカロリーの割合 */
const mealShare: HighlightCard<MealTimeInput> = {
  kind: "feedingMealShare",
  group: "habit",
  recordTypes: ["feeding"],
  evaluate({ records, slots, week }) {
    const knownDays = groupKnownDays(
      records.filter(({ occurredAt }) => isInPeriod(occurredAt, week)),
    );
    if (knownDays.size < MIN_RECORDED_DAYS) {
      return null;
    }
    const knownRecords = [...knownDays.values()].flat();
    const shares = toCalorieShares(
      knownRecords.flatMap(({ occurredAt, items }) => {
        const key = findSlot(slots, occurredAt);
        return key
          ? items.map(({ estimatedKcal }) => ({
              key,
              kcal: estimatedKcal ?? 0,
            }))
          : [];
      }),
    );
    if (!shares) {
      return null;
    }
    const times = slots.map(({ schedule }) => schedule.time);
    const nameOf = ({ schedule }: Slot) => mealNameOf(schedule.time, times);
    const top = shares[0];
    const least = shares[shares.length - 1];
    const inTimeOrder = shares.toSorted(
      (a, b) => a.key.minutes - b.key.minutes,
    );
    const isEven = top.percent - least.percent <= EVEN_PERCENT_DIFFERENCE;
    return {
      recordedAt: latestOf(knownRecords.map(({ occurredAt }) => occurredAt)),
      text: isEven
        ? `${inTimeOrder.map(({ key }) => nameOf(key)).join("と")}は、ほぼ${shares.length === 2 ? "半分" : `${shares.length}分の1`}ずつです。`
        : describeCalorieShare(top.percent, nameOf(top.key)),
      chart: calorieShareChart(inTimeOrder, top, ({ schedule }) =>
        mealLabelOf(schedule.time, times),
      ),
    };
  },
};

/** ふだん食べている時刻 */
const usualTimes: HighlightCard<MealTimeInput> = {
  kind: "feedingUsualTimes",
  group: "habit",
  recordTypes: ["feeding"],
  evaluate({ eatenAts, yesterday }) {
    const period = recentPeriod(yesterday, USUAL_TIME_DAYS);
    const ats = eatenAts.filter((at) => isInPeriod(at, period));
    if (ats.length < MIN_TIMED_RECORDS) {
      return null;
    }
    // 30 分に満たない差の 2 つの時間帯は、同じ書き方になるため 1 つにまとめる
    const times = [...new Set(findDailyTimes(ats).map(formatAroundTime))];
    if (times.length === 0) {
      return null;
    }
    return {
      recordedAt: latestOf(ats),
      text: `${times.join("と、")}に食べています。`,
      chart: {
        type: "time",
        times: [
          ...new Set(ats.map((at) => at.toISOString().slice(11, 16))),
        ].sort(),
      },
    };
  },
};

/** 「ごはんの時間」どおりに食べた回数 */
const onTimeCount: HighlightCard<MealTimeInput> = {
  kind: "feedingOnTimeCount",
  group: "habit",
  recordTypes: ["feeding"],
  evaluate({ eatenAts, slots, week }) {
    const ats = eatenAts.map((at) => at.getTime());
    // 間のおやつや、その時間に食べないことを「時間どおりでない」と数えないよう、記録ではなく、記録のある回を数える
    const meals = daysInPeriod(week).flatMap((day) =>
      slots.flatMap(({ minutes, startMinutes, endMinutes }) => {
        const start = atLocalDate(day, startMinutes);
        const end = atLocalDate(day, endMinutes);
        const recordedAts = ats.filter((at) => at >= start && at < end);
        return recordedAts.length > 0
          ? [{ day, mealAt: atLocalDate(day, minutes), recordedAts }]
          : [];
      }),
    );
    const recordedDays = new Set(meals.map(({ day }) => localDateKey(day)));
    const onTime = meals.filter(({ mealAt, recordedAts }) =>
      recordedAts.some(
        (at) => Math.abs(at - mealAt) <= ON_TIME_MINUTES * MS_PER_MINUTE,
      ),
    );
    if (recordedDays.size < MIN_RECORDED_DAYS || onTime.length === 0) {
      return null;
    }
    const otherCount = meals.length - onTime.length;
    const onTimeText = formatCount(onTime.length, "回");
    return {
      recordedAt: new Date(
        Math.max(...meals.flatMap(({ recordedAts }) => recordedAts)),
      ),
      text: `${formatCount(meals.length, "回")}のうち${onTimeText}が、ごはんの時間どおりでした。`,
      chart: {
        type: "count",
        filledCount: onTime.length,
        outlinedCount: otherCount,
        note:
          otherCount === 0
            ? `時間どおり ${onTimeText}`
            : `塗りは時間どおり ${onTimeText}、枠はそれ以外 ${formatCount(otherCount, "回")}`,
      },
    };
  },
};

/** ごはんのハイライトのうち、食べた時刻の傾向から決めるもの */
export const FEEDING_MEAL_TIME_HIGHLIGHTS = defineHighlightSet<MealTimeInput>(
  ({ feedingRecords, feedingSchedules }, { today }) => {
    const yesterday = addDays(today, -1);
    return {
      records: feedingRecords,
      eatenAts: feedingRecords
        .filter(({ items }) => items.some(isEaten))
        .map(({ occurredAt }) => occurredAt),
      slots: toFeedingSlots(feedingSchedules),
      yesterday,
      week: recentPeriod(yesterday, 7),
    };
  },
  [mealShare, usualTimes, onTimeCount],
);

/** 記録の時刻が範囲に入る「ごはんの時間」。範囲は日付をまたぐことがあるため、前後の日の時刻としても確かめる */
function findSlot(slots: readonly Slot[], at: Date): Slot | undefined {
  const minutes = at.getUTCHours() * 60 + at.getUTCMinutes();
  return slots.find(({ startMinutes, endMinutes }) =>
    [minutes - MINUTES_PER_DAY, minutes, minutes + MINUTES_PER_DAY].some(
      (time) => time >= startMinutes && time < endMinutes,
    ),
  );
}
