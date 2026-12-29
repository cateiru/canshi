import {
  compareLocalDate,
  diffDays,
  getNaiveLocalDateParts,
  type LocalDate,
  localDateKey,
  localDateToUtcMidnight,
} from "@/domain/notifications/rules/localDate";
import { shampooDueDate } from "@/domain/notifications/rules/shampooElapsed";
import { toDays, usualInterval } from "../calculations";
import type { HighlightChartValue } from "../charts";
import { defineHighlightSet, type HighlightCard } from "../definition";
import { formatCount, formatMonthDay } from "../labels";
import type { HighlightSources } from "../sources";

const MONTHS_PER_YEAR = 12;

type ShampooInput = {
  /** シャンプーした日時。古い順 */
  performedAts: readonly Date[];
  /** シャンプーした日。古い順で、同じ日は 1 つにまとめる */
  days: readonly LocalDate[];
  latestAt: Date;
  latest: LocalDate;
  /** 前回から、きょうまでの日数 */
  elapsedDays: number;
  /** ふだんの間隔。記録が足りなければ null */
  usualDays: number | null;
  settings: HighlightSources["notificationSettings"];
};

/** 前回から、ふだんの間隔より長くたっている */
const intervalExceeded: HighlightCard<ShampooInput> = {
  kind: "shampooIntervalExceeded",
  group: "difference",
  recordTypes: ["shampoo"],
  evaluate({ latestAt, elapsedDays, usualDays }) {
    if (usualDays === null || elapsedDays <= usualDays) {
      return null;
    }
    return {
      recordedAt: latestAt,
      text: `前回から${formatCount(elapsedDays, "日")}。いつもの間隔より${formatCount(elapsedDays - usualDays, "日")}長めです。`,
      chart: {
        type: "comparison",
        groups: [
          {
            title: null,
            bars: [
              daysBar("今回", elapsedDays, true),
              daysBar("ふだん", usualDays, false),
            ],
          },
        ],
        note: null,
      },
    };
  },
};

/** ことしシャンプーした回数 */
const yearCount: HighlightCard<ShampooInput> = {
  kind: "shampooYearCount",
  group: "habit",
  recordTypes: ["shampoo"],
  evaluate({ performedAts, latestAt, latest }, { today }) {
    const thisYear = performedAts
      .map(getNaiveLocalDateParts)
      .filter(({ year }) => year === today.year);
    if (thisYear.length < 2) {
      return null;
    }
    return {
      recordedAt: latestAt,
      text: `ことしは${formatCount(thisYear.length, "回")}シャンプーしました。`,
      chart: {
        type: "column",
        columns: Array.from({ length: MONTHS_PER_YEAR }, (_, index) => {
          const month = index + 1;
          const count = thisYear.filter((day) => day.month === month).length;
          const isFuture = month > today.month;
          return {
            label: `${month}月`,
            value: isFuture ? null : count,
            valueText: isFuture ? null : formatCount(count, "回"),
            isEmphasized: month === latest.month,
          };
        }),
        average: null,
        note: null,
      },
    };
  },
};

/** ふだん何日ごとにシャンプーしているか */
const usualIntervalDays: HighlightCard<ShampooInput> = {
  kind: "shampooUsualInterval",
  group: "habit",
  recordTypes: ["shampoo"],
  evaluate({ days, latestAt, latest, usualDays }) {
    if (usualDays === null) {
      return null;
    }
    const [beforePrevious, previous] = days.slice(-3);
    return {
      recordedAt: latestAt,
      text: `平均${formatCount(usualDays, "日")}ごとに、シャンプーしています。`,
      chart: {
        type: "comparison",
        groups: [
          {
            title: null,
            bars: [
              intervalBar(previous, latest, true),
              intervalBar(beforePrevious, previous, false),
            ],
          },
        ],
        note: null,
      },
    };
  },
};

/** 前回から、通知の設定の「シャンプーの時期」の期間がたった */
const elapsed: HighlightCard<ShampooInput> = {
  kind: "shampooElapsed",
  group: "milestone",
  recordTypes: ["shampoo"],
  evaluate({ latestAt, latest, elapsedDays, usualDays, settings }, { today }) {
    const { isEnabled, months } = settings.shampooElapsed;
    if (
      !isEnabled ||
      compareLocalDate(today, shampooDueDate(latestAt, months)) < 0
    ) {
      return null;
    }
    return {
      recordedAt: latestAt,
      text: `前回のシャンプーから、${formatCount(elapsedDays, "日")}たちました。`,
      // ふだんの間隔がわからないとき・もう過ぎたときは、線の終わりにする日がないため文だけにする
      chart:
        usualDays !== null && elapsedDays <= usualDays
          ? {
              type: "progress",
              startLabel: formatMonthDay(latest),
              currentLabel: "きょう",
              endLabel: `いつも ${formatCount(usualDays, "日")}`,
              progress: elapsedDays / usualDays,
            }
          : null,
    };
  },
};

/** シャンプーのハイライト */
export const SHAMPOO_HIGHLIGHTS = defineHighlightSet<ShampooInput>(
  ({ shampooPerformedAts, notificationSettings }, { today }) => {
    const latestAt = shampooPerformedAts.at(-1);
    if (!latestAt) {
      return null;
    }
    const latest = getNaiveLocalDateParts(latestAt);
    // 間隔は暦日で数える。同じ日に 2 回記録しても、間隔が 0 日にならないよう 1 回とみなす
    const days = distinctDays(shampooPerformedAts);
    const interval = usualInterval(days.map(localDateToUtcMidnight));
    return {
      performedAts: shampooPerformedAts,
      days,
      latestAt,
      latest,
      elapsedDays: diffDays(today, latest),
      usualDays: interval === null ? null : toDays(interval),
      settings: notificationSettings,
    };
  },
  [intervalExceeded, yearCount, usualIntervalDays, elapsed],
);

/** 記録のある日を、重複なしで古い順に並べる */
function distinctDays(ats: readonly Date[]): LocalDate[] {
  const days = ats.map(getNaiveLocalDateParts);
  return [
    ...new Map(days.map((day) => [localDateKey(day), day] as const)).values(),
  ];
}

function daysBar(
  label: string,
  days: number,
  isEmphasized: boolean,
): HighlightChartValue {
  return {
    label,
    value: days,
    valueText: formatCount(days, "日"),
    isEmphasized,
  };
}

/** 続けて行った 2 回の間隔 */
function intervalBar(from: LocalDate, to: LocalDate, isEmphasized: boolean) {
  return daysBar(formatDateRange(from, to), diffDays(to, from), isEmphasized);
}

/**
 * 2 つの日のあいだを短く表す。ふつうは「9〜11月」にし、間隔が短い・長いときに隣の期間と同じ文字に
 * ならないよう、同じ月の中では「11/3〜10」、1 年以上あいたら「2025〜2026年」にする
 */
function formatDateRange(from: LocalDate, to: LocalDate): string {
  const months =
    (to.year - from.year) * MONTHS_PER_YEAR + (to.month - from.month);
  if (months === 0) {
    return `${from.month}/${from.day}〜${to.day}`;
  }
  return months >= MONTHS_PER_YEAR
    ? `${from.year}〜${to.year}年`
    : `${from.month}〜${to.month}月`;
}
