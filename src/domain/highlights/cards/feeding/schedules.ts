import type { FeedingSchedule } from "@/db/schema";
import { mealNameOf } from "@/domain/feeding-schedules/mealName";
import {
  atLocalDate,
  type FeedingSlot,
  toFeedingSlots,
} from "@/domain/notifications/rules/feedingSchedule";
import {
  addDays,
  type LocalDate,
} from "@/domain/notifications/rules/localDate";
import {
  defineHighlightSet,
  type HighlightCard,
  type HighlightContext,
} from "../../definition";
import { formatCount, formatMonthDay } from "../../labels";

/** 記録があるかを確かめる、最近の回の数。1 日に 1 回なので、1 週間分 */
const RECENT_MEAL_COUNT = 7;
/** 記録のない回が、いくつ続いたら伝えるか */
const MIN_MISSED_COUNT = 2;

type ScheduleInput = {
  /** 記録のない回が続いている、ごはんの時間。時刻の早い順 */
  missed: readonly MissedMeal[];
};

type MissedMeal = {
  /** 「夜ごはん」など */
  name: string;
  /** HH:MM */
  time: string;
  /** 記録のない回の日。古い順 */
  days: readonly LocalDate[];
  /** 記録のない回が続く前の、最後の記録の日時 */
  lastRecordedAt: Date;
};

/** 同じ時間のごはんの記録が、2 日以上続けてない */
const mealNotRecorded: HighlightCard<ScheduleInput> = {
  kind: "feedingMealNotRecorded",
  group: "attention",
  recordTypes: ["feeding"],
  evaluate({ missed }) {
    if (missed.length === 0) {
      return null;
    }
    // 1 枚で伝えるのは 1 つの時間だけにし、いちばん長く続いているものを選ぶ
    const { name, time, days, lastRecordedAt } = missed.reduce(
      (longest, meal) =>
        meal.days.length > longest.days.length ? meal : longest,
    );
    return {
      recordedAt: lastRecordedAt,
      text: `${name}の記録が、${formatCount(days.length, "日")}続けてありません。`,
      chart: {
        type: "list",
        items: days.map((day) => ({
          label: `${formatMonthDay(day)} ${time}`,
          valueText: "記録なし",
          isEmphasized: true,
        })),
      },
    };
  },
};

/** ごはんのハイライトのうち、「ごはんの時間」から決めるもの */
export const FEEDING_SCHEDULE_HIGHLIGHTS = defineHighlightSet<ScheduleInput>(
  ({ feedingRecords, feedingSchedules }, context) => {
    const times = feedingSchedules.map(({ time }) => time);
    const recordedAts = feedingRecords.map(({ occurredAt }) => occurredAt);
    return {
      // 範囲は、通知をオフにした時間も含めたすべての時間で決まるため、範囲を決めてから除く
      missed: toFeedingSlots(feedingSchedules)
        .filter(({ schedule }) => schedule.remindIfNotRecorded)
        .flatMap((slot) => {
          const { time } = slot.schedule;
          const missed = findMissedDays(slot, recordedAts, context);
          return missed
            ? [{ name: mealNameOf(time, times), time, ...missed }]
            : [];
        }),
    };
  },
  [mealNotRecorded],
);

/**
 * 最近の回のうち、新しいほうから続けて記録のない日。続いていなければ null。
 *
 * 遅れてあげて記録することもあるため、記録とみなす範囲（`toFeedingSlots`）が終わった回だけを見る。
 * ごはんの時間は家ごとの設定なので、その時間には食べない猫や、記録をやめた猫に出し続けないよう、
 * 最近の回に 1 つも記録がなければ出さない
 */
function findMissedDays(
  { startMinutes, endMinutes }: FeedingSlot<Pick<FeedingSchedule, "time">>,
  recordedAts: readonly Date[],
  { today, clock }: HighlightContext,
): Pick<MissedMeal, "days" | "lastRecordedAt"> | null {
  // 範囲の終わりは翌日の昼までのことがあり、きょうときのうの回が、まだ終わっていないことがある
  const recentMeals = Array.from({ length: RECENT_MEAL_COUNT + 2 }, (_, ago) =>
    addDays(today, -ago),
  )
    .filter((day) => clock.hasPassed(new Date(atLocalDate(day, endMinutes))))
    .slice(0, RECENT_MEAL_COUNT)
    .map((day) => ({
      day,
      recordedAt: recordedAts
        .map((at) => at.getTime())
        .filter(
          (at) =>
            at >= atLocalDate(day, startMinutes) &&
            at < atLocalDate(day, endMinutes),
        )
        .sort((a, b) => a - b)
        .at(-1),
    }));
  const lastRecordedIndex = recentMeals.findIndex(
    ({ recordedAt }) => recordedAt !== undefined,
  );
  const lastRecordedAt = recentMeals[lastRecordedIndex]?.recordedAt;
  if (lastRecordedAt === undefined || lastRecordedIndex < MIN_MISSED_COUNT) {
    return null;
  }
  return {
    days: recentMeals
      .slice(0, lastRecordedIndex)
      .map(({ day }) => day)
      .reverse(),
    lastRecordedAt: new Date(lastRecordedAt),
  };
}
