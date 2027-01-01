import {
  addDays,
  getLocalDateParts,
  getNaiveLocalNow,
  type LocalDate,
  localDateKey,
} from "./localDate";
import type {
  FeedingScheduleForRule,
  HouseholdNotificationCandidate,
} from "./types";

const MS_PER_SECOND = 1000;
const MS_PER_MINUTE = 60 * MS_PER_SECOND;
const MINUTES_PER_DAY = 24 * 60;
const MS_PER_DAY = MINUTES_PER_DAY * MS_PER_MINUTE;

/** 記録がないときのリマインダーを出す間隔。ごはんの時刻からこの間隔ごとに、次のごはんの時刻まで出す */
export const FEEDING_REMINDER_INTERVAL_MS = 60 * MS_PER_MINUTE;

/**
 * ごはん記録を探す範囲として、判定に必要な期間。範囲の始まりは最も早くて前日のごはんの時刻の
 * 12 時間前（ごはんの時間が 1 つだけのとき）のため、それより長くとる（`generate.ts` がこの期間の記録を取得する）
 */
export const FEEDING_RECORD_LOOKBACK_MS = 2 * MS_PER_DAY;

function toMinutes(time: string): number {
  const [hours, minutes] = time.split(":").map(Number);
  return hours * 60 + minutes;
}

/**
 * ある時点（naive UTC）までに記録されたとみなす記録の範囲の終わり（その時点を含めない半開区間の
 * 終わり）。判定する時刻より後の記録（先の日時で入力されたもの）は、まだあげていないため数えない。
 * 判定する時刻ちょうどの記録も含めるため、次の秒ちょうどにする。日時は DB に秒単位で保存され、
 * INSERT するときの確認でも秒未満は切り捨てられるため、ミリ秒だけ進めると現在の秒の記録が
 * 範囲から外れてしまう
 */
export function feedingRecordedUntil(naiveNow: Date): Date {
  return new Date(
    Math.floor(naiveNow.getTime() / MS_PER_SECOND) * MS_PER_SECOND +
      MS_PER_SECOND,
  );
}

/** `date` の 0 時から `minutes` 分後（naive UTC のミリ秒） */
export function atLocalDate(date: LocalDate, minutes: number): number {
  return (
    Date.UTC(date.year, date.month - 1, date.day) + minutes * MS_PER_MINUTE
  );
}

/** 1 つのごはんの時間と、その回の記録とみなす範囲。どれも、その日の 0 時からの分 */
export type FeedingSlot<Schedule> = {
  schedule: Schedule;
  minutes: number;
  /** 範囲の始まり（含む）。前の日にかかるときは 0 より小さい */
  startMinutes: number;
  /** 範囲の終わり（含まない）。次の日にかかるときは 24 時間より大きい */
  endMinutes: number;
  /** 次のごはんの時刻。次の日になるときは 24 時間以上 */
  nextMinutes: number;
};

/**
 * 家のごはんの時間を時刻順に並べ、各時刻の「前後の範囲」を、前の時刻との中間から次の時刻との
 * 中間までとする（時刻が 1 つだけなら前後 12 時間）。日付をまたいで、最後の時刻の次は翌日の
 * 最初の時刻になる。範囲は始まりを含み終わりを含まない半開区間とし、1 件の記録が隣り合う
 * 2 つの時刻の両方に数えられないようにする
 */
export function toFeedingSlots<Schedule extends { time: string }>(
  schedules: readonly Schedule[],
): FeedingSlot<Schedule>[] {
  const sorted = schedules
    .map((schedule) => ({ schedule, minutes: toMinutes(schedule.time) }))
    .sort((a, b) => a.minutes - b.minutes);
  return sorted.map(({ schedule, minutes }, index) => {
    // 前後の時刻。範囲の外側になる場合は前日・翌日の時刻として 1 日ずらす
    const previous =
      sorted[index - 1]?.minutes ??
      sorted[sorted.length - 1].minutes - MINUTES_PER_DAY;
    const next =
      sorted[index + 1]?.minutes ?? sorted[0].minutes + MINUTES_PER_DAY;
    return {
      schedule,
      minutes,
      startMinutes: (previous + minutes) / 2,
      endMinutes: (minutes + next) / 2,
      nextMinutes: next,
    };
  });
}

/**
 * 家のごはんの時間の通知と、記録がないときのリマインダーを判定する。通知は猫ごとではなく
 * 家に 1 件だけ出す（家のメンバーに猫の数だけ届かないようにするため）。
 *
 * ごはんの時刻から次のごはんの時刻までの間に、次のものを出す。次の時刻になったら、次の回の通知に
 * 切り替わるため、前の回のものは出さない。
 * - 時刻から 1 時間までは「ごはんの時間です」。1 時間を過ぎたら出さない（ごはんの時間を設定した
 *   直後に、その日の過ぎた時間の通知が出ないようにするため）
 * - 1 時間たつごとに、記録がないときのリマインダー。何回目か（`reminderCount`）で文言を変える
 *
 * `recentFeedingAts` は家の猫すべてのごはん記録で、どれかの猫の記録が、前の時刻との中間
 * （`toFeedingSlots` の範囲の始まり）から次の時刻までにあれば「記録がある」とみなし、どちらも出さない。
 * 次の時刻との中間より後の記録は、次の回の記録としても数える（リマインダーを見てからあげたときに、
 * その回のリマインダーを止めるため）。判定する時刻より後の記録（先の日時で入力されたもの）は、
 * まだあげていないため数えない
 *
 * 候補の `recordWindow` は、判定する時刻で切らずに範囲そのものを持つ。判定する時刻より後の記録を
 * 数えないのは判定のときだけで、書き込むときは、その時点までの記録で確かめ直す
 * （`insertHouseholdNotification`・`resendFeedingReminder`）。スケジュール実行のステップが遅れたり
 * 再試行されたりして、判定する時刻より後に記録されても、通知を出さないようにするため
 *
 * ごはん記録の発生日時は naive UTC（`localDate.ts` のコメント参照）のため、`now` も
 * ローカル時計の数字の naive UTC にして比べる。次の時刻は翌日になることがあるため、
 * 今日と昨日の回をそれぞれ判定する。`dedupe_key` には通知を出した日ではなく、その回のごはんの
 * 日付を含める。リマインダーは何回目でも同じ `dedupe_key` にし、1 回のごはんにつき 1 件の通知を
 * 書き換えて使う
 */
export function evaluateFeedingSchedule(
  householdId: string,
  now: Date,
  timezone: string,
  schedules: FeedingScheduleForRule[],
  recentFeedingAts: Date[],
): HouseholdNotificationCandidate[] {
  if (schedules.length === 0) {
    return [];
  }

  const naiveNow = getNaiveLocalNow(now, timezone);
  const nowAt = naiveNow.getTime();
  const recordedUntil = feedingRecordedUntil(naiveNow).getTime();
  const today = getLocalDateParts(now, timezone);
  const feedingTimes = recentFeedingAts.map((at) => at.getTime());
  const candidates: HouseholdNotificationCandidate[] = [];

  for (const slot of toFeedingSlots(schedules)) {
    const { schedule } = slot;
    for (const date of [today, addDays(today, -1)]) {
      const slotAt = atLocalDate(date, slot.minutes);
      const windowStart = atLocalDate(date, slot.startMinutes);
      const nextSlotAt = atLocalDate(date, slot.nextMinutes);
      if (nowAt < slotAt || nowAt >= nextSlotAt) {
        continue;
      }
      // 次の時刻より前に判定しているため、数える記録は必ず範囲の終わりより前になる
      if (feedingTimes.some((at) => at >= windowStart && at < recordedUntil)) {
        continue;
      }

      const dateKey = localDateKey(date);
      const base = {
        householdId,
        referenceId: schedule.id,
        time: schedule.time,
        recordWindow: {
          start: new Date(windowStart),
          end: new Date(nextSlotAt),
        },
      };
      const reminderCount = Math.floor(
        (nowAt - slotAt) / FEEDING_REMINDER_INTERVAL_MS,
      );
      if (reminderCount === 0) {
        if (schedule.notifyAtTime) {
          candidates.push({
            ...base,
            kind: "feeding_time",
            dedupeKey: `household:${householdId}:feeding_time:${schedule.id}:${dateKey}`,
            dueAt: new Date(slotAt),
          });
        }
      } else if (schedule.remindIfNotRecorded) {
        candidates.push({
          ...base,
          kind: "feeding_not_recorded",
          dedupeKey: `household:${householdId}:feeding_not_recorded:${schedule.id}:${dateKey}`,
          dueAt: new Date(
            slotAt + reminderCount * FEEDING_REMINDER_INTERVAL_MS,
          ),
          reminderCount,
        });
      }
    }
  }

  return candidates;
}
