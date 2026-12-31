import {
  diffDays,
  type LocalDate,
  localDateToUtcMidnight,
  parseDateOnly,
} from "@/domain/notifications/rules/localDate";
import {
  anniversaryProgressChart,
  findNextAnniversary,
} from "../anniversaries";
import { defineHighlightSet, type HighlightCard } from "../definition";
import { formatCount, formatMonthDay, formatRestDays } from "../labels";

/** 記念日までの日数を伝え始める、記念日までの日数 */
const ANNIVERSARY_SHOWN_DAYS = 30;

/** お迎えからの日数の、進み具合の線の終わり。最後のものを過ぎたら、日数を伝えない */
const DAYS_GOALS = [
  { days: 7, label: "1週間" },
  { days: 30, label: "30日間" },
  { days: 100, label: "100日間" },
];

type AdoptionInput = {
  adoptedDay: LocalDate;
  /** お迎えからの日数。お迎えした日は 0 */
  elapsedDays: number;
};

/** お迎え記念日の当日と、もうすぐ記念日になるとき */
const anniversary: HighlightCard<AdoptionInput> = {
  kind: "adoptionAnniversary",
  group: "milestone",
  recordTypes: ["adoption"],
  evaluate({ adoptedDay }, { today }) {
    const next = findNextAnniversary(adoptedDay, today);
    if (next.restDays > ANNIVERSARY_SHOWN_DAYS) {
      return null;
    }
    const { years, day, restDays } = next;
    return {
      recordedAt: localDateToUtcMidnight(today),
      text: `お迎えから、${formatRestDays(restDays)}で${years}年です。`,
      chart: anniversaryProgressChart(
        next,
        years === 1 ? "お迎え" : `${years - 1}年`,
        `${formatMonthDay(day)} ${years}年`,
      ),
    };
  },
};

/** お迎えから 100 日になるまでの日数 */
const elapsed: HighlightCard<AdoptionInput> = {
  kind: "adoptionElapsed",
  group: "milestone",
  recordTypes: ["adoption"],
  evaluate({ adoptedDay, elapsedDays }, { today }) {
    const goal = DAYS_GOALS.find(({ days }) => elapsedDays <= days);
    // お迎えした日は、まだ 0 日
    if (!goal || elapsedDays === 0) {
      return null;
    }
    return {
      recordedAt: localDateToUtcMidnight(today),
      text: `お迎えから、きょうで${formatCount(elapsedDays, "日")}です。`,
      chart: {
        type: "progress",
        startLabel: formatMonthDay(adoptedDay),
        currentLabel: "きょう",
        endLabel: goal.label,
        progress: elapsedDays / goal.days,
      },
    };
  },
};

/** お迎えのハイライト */
export const ADOPTION_HIGHLIGHTS = defineHighlightSet<AdoptionInput>(
  (_sources, { cat, today }) => {
    if (!cat.adoptedAt) {
      return null;
    }
    const adoptedDay = parseDateOnly(cat.adoptedAt);
    const elapsedDays = diffDays(today, adoptedDay);
    return elapsedDays < 0 ? null : { adoptedDay, elapsedDays };
  },
  [anniversary, elapsed],
);
