import type { ResolvedNotificationSettings } from "@/domain/notifications/rules";
import {
  compareLocalDate,
  diffDays,
  getNaiveLocalDateParts,
  type LocalDate,
  localDateKey,
  localDateToUtcMidnight,
} from "@/domain/notifications/rules/localDate";
import { shampooDueDate } from "@/domain/notifications/rules/shampooElapsed";
import { toDays, usualInterval } from "./calculations";
import type { HighlightChartValue } from "./charts";
import type { Highlight } from "./highlight";
import { formatCount, formatMonthDay } from "./labels";

const MONTHS_PER_YEAR = 12;

export type ShampooHighlightInput = {
  /** シャンプーした日時。古い順で、きょうまでのもの */
  performedAts: readonly Date[];
  /** 通知の設定の「シャンプーの時期」 */
  elapsedSetting: ResolvedNotificationSettings["shampooElapsed"];
};

/** シャンプーのハイライト */
export function evaluateShampooHighlights(
  today: LocalDate,
  { performedAts, elapsedSetting }: ShampooHighlightInput,
): Highlight[] {
  const latestAt = performedAts.at(-1);
  if (!latestAt) {
    return [];
  }
  const latest = getNaiveLocalDateParts(latestAt);
  const elapsedDays = diffDays(today, latest);
  // 間隔は暦日で数える。同じ日に 2 回記録しても、間隔が 0 日にならないよう 1 回とみなす
  const days = distinctDays(performedAts);
  const interval = usualInterval(days.map(localDateToUtcMidnight));
  const usualDays = interval === null ? null : toDays(interval);

  const base = {
    recordTypes: ["shampoo"],
    recordedAt: latestAt,
  } satisfies Partial<Highlight>;
  const highlights: Highlight[] = [];

  if (usualDays !== null && elapsedDays > usualDays) {
    highlights.push({
      ...base,
      kind: "shampooIntervalExceeded",
      group: "difference",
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
    });
  }

  const thisYear = performedAts
    .map(getNaiveLocalDateParts)
    .filter(({ year }) => year === today.year);
  if (thisYear.length >= 2) {
    highlights.push({
      ...base,
      kind: "shampooYearCount",
      group: "habit",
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
    });
  }

  if (usualDays !== null) {
    const [beforePrevious, previous] = days.slice(-3);
    highlights.push({
      ...base,
      kind: "shampooUsualInterval",
      group: "habit",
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
    });
  }

  const { isEnabled, months } = elapsedSetting;
  if (
    isEnabled &&
    compareLocalDate(today, shampooDueDate(latestAt, months)) >= 0
  ) {
    highlights.push({
      ...base,
      kind: "shampooElapsed",
      group: "milestone",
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
    });
  }

  return highlights;
}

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
