import {
  formatMilestoneAge,
  getMonthsOnBirthDay,
} from "@/domain/cats/birthday";
import {
  diffDays,
  localDateToUtcMidnight,
  parseDateOnly,
} from "@/domain/notifications/rules/localDate";
import {
  anniversaryProgressChart,
  findNextAnniversary,
  type NextAnniversary,
} from "../anniversaries";
import { defineHighlightSet, type HighlightCard } from "../definition";
import { formatCount, formatMonthDay, formatRestDays } from "../labels";
import type { HighlightSources } from "../sources";

const MONTHS_PER_YEAR = 12;
const MONTHS_PER_HALF_YEAR = 6;

/** 誕生日までの日数を伝え始める、誕生日までの日数 */
const UPCOMING_DAYS = 14;

/** 生後の日数の区切り。通知（`evaluateDaysMilestone`）と同じ */
const DAYS_MILESTONE = 100;
/** 生後の日数の区切りを伝え始める、区切りまでの日数 */
const DAYS_MILESTONE_SHOWN_DAYS = 14;

type BirthdayInput = {
  /** きょうが毎月の生まれた日と同じ日なら、生まれてからの月数。違う日なら null */
  months: number | null;
  /** 生まれてからの日数 */
  ageDays: number;
  /** 次の誕生日 */
  next: NextAnniversary;
  settings: HighlightSources["notificationSettings"];
};

/** 誕生日の当日 */
const birthdayToday: HighlightCard<BirthdayInput> = {
  kind: "birthdayToday",
  group: "milestone",
  recordTypes: ["birthday"],
  evaluate({ next }, { today }) {
    return next.restDays === 0
      ? {
          recordedAt: localDateToUtcMidnight(today),
          text: `きょうは誕生日です。${next.years}歳になりました。`,
          chart: null,
          placement: "first",
        }
      : null;
  },
};

/** 半年ごとの節目。1 歳になるまでは 1 か月ごと */
const ageMilestone: HighlightCard<BirthdayInput> = {
  kind: "birthdayAgeMilestone",
  group: "milestone",
  recordTypes: ["birthday"],
  evaluate({ months, next }, { today }) {
    const age = months === null ? null : formatAgeMilestone(months);
    if (age === null) {
      return null;
    }
    return {
      recordedAt: localDateToUtcMidnight(today),
      text: `きょうで${age}です。`,
      chart: anniversaryProgressChart(
        next,
        `${next.years - 1}歳`,
        `${next.years}歳`,
      ),
    };
  },
};

/** 生後 100 日ごとの節目 */
const daysMilestone: HighlightCard<BirthdayInput> = {
  kind: "birthdayDaysMilestone",
  group: "milestone",
  recordTypes: ["birthday"],
  evaluate({ ageDays, settings }, { today }) {
    // 生まれた日は 0 日で、節目ではない
    const milestone =
      Math.max(Math.ceil(ageDays / DAYS_MILESTONE), 1) * DAYS_MILESTONE;
    const restDays = milestone - ageDays;
    if (
      !settings.daysMilestone.isEnabled ||
      restDays > DAYS_MILESTONE_SHOWN_DAYS
    ) {
      return null;
    }
    return {
      recordedAt: localDateToUtcMidnight(today),
      text: `${formatRestDays(restDays)}で、生後${formatCount(milestone, "日")}です。`,
      chart: {
        type: "progress",
        startLabel: formatCount(milestone - DAYS_MILESTONE, "日"),
        currentLabel: "きょう",
        endLabel: formatCount(milestone, "日"),
        progress: 1 - restDays / DAYS_MILESTONE,
      },
    };
  },
};

/** もうすぐ誕生日になる */
const upcoming: HighlightCard<BirthdayInput> = {
  kind: "birthdayUpcoming",
  group: "milestone",
  recordTypes: ["birthday"],
  evaluate({ next }, { today }) {
    if (next.restDays === 0 || next.restDays > UPCOMING_DAYS) {
      return null;
    }
    return {
      recordedAt: localDateToUtcMidnight(today),
      text: `誕生日まで、${formatRestDays(next.restDays)}です。`,
      chart: anniversaryProgressChart(
        next,
        `${next.years - 1}歳`,
        `${formatMonthDay(next.day)} ${next.years}歳`,
      ),
    };
  },
};

/** 誕生日のハイライト。当日のものを、あと何日かを伝えるものより先に並べる */
export const BIRTHDAY_HIGHLIGHTS = defineHighlightSet<BirthdayInput>(
  ({ notificationSettings }, { cat, today }) => {
    // 年・年月までしかわからないときの月・日は、補った 1 月・1 日なので、本当の誕生日ではない
    if (!cat.birthDate || cat.birthDatePrecision !== "day") {
      return null;
    }
    const birthDay = parseDateOnly(cat.birthDate);
    const ageDays = diffDays(today, birthDay);
    return ageDays < 0
      ? null
      : {
          months: getMonthsOnBirthDay(cat.birthDate, today),
          ageDays,
          next: findNextAnniversary(birthDay, today),
          settings: notificationSettings,
        };
  },
  [birthdayToday, ageMilestone, daysMilestone, upcoming],
);

/** 「生後3ヶ月」「3歳半」。1 か月ごと・半年ごとの節目でなければ null。誕生日は、当日のカードで伝える */
function formatAgeMilestone(months: number): string | null {
  if (months < MONTHS_PER_YEAR) {
    return formatMilestoneAge({ kind: "monthly", months });
  }
  return months % MONTHS_PER_YEAR === MONTHS_PER_HALF_YEAR
    ? `${Math.floor(months / MONTHS_PER_YEAR)}歳半`
    : null;
}
