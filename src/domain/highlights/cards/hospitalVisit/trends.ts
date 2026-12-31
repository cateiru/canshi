import { formatYen } from "@/domain/expenses/labels";
import {
  getNaiveLocalDateParts,
  type LocalDate,
  localDateKey,
} from "@/domain/notifications/rules/localDate";
import { distinctDays } from "../../calculations";
import { defineHighlightSet, type HighlightCard } from "../../definition";
import { formatCount, formatMonthDay } from "../../labels";
import { listRepeats, yearCountContent } from "../../monthlyCounts";
import type { HighlightHospitalVisit } from "../../sources";

/** 順位に並べる通院の数 */
const RANKED_VISIT_COUNT = 3;

type TrendInput = {
  /** 通院の記録。古い順で、1 つ以上ある */
  visits: readonly HighlightHospitalVisit[];
  latestAt: Date;
};

/** ことし通院した回数 */
const yearCount: HighlightCard<TrendInput> = {
  kind: "hospitalVisitYearCount",
  group: "habit",
  recordTypes: ["hospitalVisit"],
  evaluate({ visits, latestAt }, { today }) {
    // 1 件の記録にひもづけられる症状は 1 つだけ。1 回の通院を症状ごとに分けて記録しても、1 回と数える
    const days = distinctDays(visits.map(({ visitedAt }) => visitedAt));
    const content = yearCountContent(days, today, "通院しました");
    return content && { recordedAt: latestAt, ...content };
  },
};

/** 同じ症状か、同じ理由の通院をくり返している */
const repeatedReason: HighlightCard<TrendInput> = {
  kind: "hospitalVisitRepeatedReason",
  group: "habit",
  recordTypes: ["hospitalVisit"],
  evaluate({ visits }, { today }) {
    const [repeat] = listRepeats(
      visits.map(({ symptomType, reason, visitedAt }) => ({
        name: (symptomType ?? reason).trim(),
        at: visitedAt,
      })),
      today,
    );
    return repeat
      ? {
          recordedAt: repeat.latestAt,
          topic: repeat.name,
          text: `「${repeat.name}」での通院は、この1年で${formatCount(repeat.count, "回目")}です。`,
          chart: repeat.chart,
        }
      : null;
  },
};

/** ことしの通院の費用 */
const yearExpense: HighlightCard<TrendInput> = {
  kind: "hospitalVisitYearExpense",
  group: "habit",
  recordTypes: ["hospitalVisit"],
  evaluate({ visits }, { today }) {
    const days = listExpenseDays(
      visits.filter(
        ({ visitedAt }) =>
          getNaiveLocalDateParts(visitedAt).year === today.year,
      ),
    );
    if (days.length < 2) {
      return null;
    }
    const total = days.reduce((sum, { amountYen }) => sum + amountYen, 0);
    return {
      recordedAt: days[days.length - 1].latestAt,
      text: `ことしの通院の費用は、${formatYen(total)}です。`,
      chart: {
        type: "ranking",
        items: days
          .toSorted((a, b) => b.amountYen - a.amountYen)
          .slice(0, RANKED_VISIT_COUNT)
          .map(({ day, reasons, amountYen }, index) => ({
            label: `${formatMonthDay(day)}・${reasons.join("、")}`,
            value: amountYen,
            valueText: formatYen(amountYen),
            isEmphasized: index === 0,
          })),
      },
    };
  },
};

/** 通院のハイライトのうち、回数・理由・費用の傾向から決めるもの */
export const HOSPITAL_VISIT_TREND_HIGHLIGHTS = defineHighlightSet<TrendInput>(
  ({ hospitalVisits: visits }) =>
    visits.length > 0
      ? { visits, latestAt: visits[visits.length - 1].visitedAt }
      : null,
  [yearCount, repeatedReason, yearExpense],
);

/** 1 日の通院にかかった費用 */
type ExpenseDay = {
  day: LocalDate;
  /** 病院代のある通院の理由。重複なし */
  reasons: string[];
  amountYen: number;
  latestAt: Date;
};

/**
 * 通院した日ごとの費用。古い順で、費用のわからない日と、0 円の日は含まない。`visits` は古い順に渡す。
 * いくつもの通院で分け合っている支出は、いちばん早い通院の日に、1 回だけ数える
 */
function listExpenseDays(
  visits: readonly HighlightHospitalVisit[],
): ExpenseDay[] {
  const paidVisits = visits.flatMap(({ visitedAt, reason, expense }) =>
    expense ? { visitedAt, reason, expense } : [],
  );
  const countedIds = new Set<string>();
  const byDay = Map.groupBy(paidVisits, ({ visitedAt }) =>
    localDateKey(getNaiveLocalDateParts(visitedAt)),
  );
  return [...byDay.values()]
    .map((ofDay) => {
      let amountYen = 0;
      for (const { expense } of ofDay) {
        amountYen += countedIds.has(expense.id) ? 0 : expense.amountYen;
        countedIds.add(expense.id);
      }
      const latestAt = ofDay[ofDay.length - 1].visitedAt;
      return {
        day: getNaiveLocalDateParts(latestAt),
        reasons: [...new Set(ofDay.map(({ reason }) => reason))],
        amountYen,
        latestAt,
      };
    })
    .filter(({ amountYen }) => amountYen > 0);
}
