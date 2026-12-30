import {
  addDays,
  getNaiveLocalDateParts,
  type LocalDate,
  localDateKey,
} from "@/domain/notifications/rules/localDate";
import {
  isChangedBy,
  latestOf,
  type Period,
  recentPeriod,
} from "../../calculations";
import { defineHighlightSet, type HighlightCard } from "../../definition";
import { formatMilliliters } from "../../labels";
import type { HighlightWaterRecord } from "../../sources";
import {
  averageAmount,
  DAYS_PER_WEEK,
  type DailyAmounts,
  describeDifference,
  findWeeklyTrend,
  recordedDaysOfWeek,
  weekColumnChart,
  weekComparisonBars,
  weeklyTrendChart,
} from "../../weeklyAmounts";

/** 1 日に飲んだ量 */
type WaterDay = {
  intakeMl: number;
  /** こぼれた記録があり、飲んだ量が多めに出ているか */
  hasSpill: boolean;
  /** もとになった記録のうち、いちばん新しいものの日時 */
  latestAt: Date;
};

/** 7 日間の、1 日あたりの平均 */
type WaterWeek = Pick<WaterDay, "intakeMl" | "latestAt">;

type IntakeInput = {
  /** 残量のない記録がある日は含まない */
  totals: DailyAmounts<WaterDay>;
  /** 途中のきょうを入れると少なく見えるため、どのカードも、きのうまでの日で比べる */
  yesterday: LocalDate;
  /** きのうで終わる 7 日（今週）・先週・2 週前・3 週前の順。記録が足りない週は null */
  weeks: readonly (WaterWeek | null)[];
};

/** きのう飲んだ量が、いつもと大きく違う */
const yesterdayIntake: HighlightCard<IntakeInput> = {
  kind: "waterYesterdayIntake",
  group: "attention",
  recordTypes: ["water"],
  evaluate({ totals, yesterday }) {
    const target = totals.get(localDateKey(yesterday));
    const usual = averageOfWeek(
      totals,
      recentPeriod(addDays(yesterday, -1), DAYS_PER_WEEK),
    );
    if (!target || !usual) {
      return null;
    }
    const intakeMl = Math.round(target.intakeMl);
    const isMore = intakeMl > usual.intakeMl;
    if (
      !isChangedBy(0.5, intakeMl, usual.intakeMl) ||
      // こぼれた分も飲んだ量に入るため、たくさん飲んだとは言えない
      (isMore && target.hasSpill)
    ) {
      return null;
    }
    return {
      recordedAt: target.latestAt,
      text: `きのう飲んだ量は、いつもの${isMore ? "1.5倍以上" : "半分以下"}でした。`,
      chart: weekColumnChart(
        totals,
        recentPeriod(yesterday, DAYS_PER_WEEK),
        "intakeMl",
        usual.intakeMl,
        null,
      ),
    };
  },
};

/** 週の平均が、3 週続けて増えた */
const intakeTrend: HighlightCard<IntakeInput> = {
  kind: "waterIntakeTrend",
  group: "attention",
  recordTypes: ["water"],
  evaluate({ weeks }) {
    const recorded = weeks.filter((week) => week !== null);
    const averages = recorded.map(({ intakeMl }) => intakeMl);
    if (
      recorded.length < weeks.length ||
      findWeeklyTrend(averages, 0.2) !== "increasing"
    ) {
      return null;
    }
    return {
      recordedAt: recorded[0].latestAt,
      text: "飲んだ量が、3週続けて増えています。",
      chart: weeklyTrendChart(averages, formatMilliliters),
    };
  },
};

/** 先週より、飲んだ量が増えた・減った */
const weekIntakeChanged: HighlightCard<IntakeInput> = {
  kind: "waterWeekIntakeChanged",
  group: "difference",
  recordTypes: ["water"],
  evaluate({ weeks: [current, previous] }) {
    if (!current || !previous || !isWeekChanged(current, previous)) {
      return null;
    }
    return {
      recordedAt: current.latestAt,
      text: `飲んだ量が、先週より1日${describeDifference(current.intakeMl, previous.intakeMl, formatMilliliters)}です。`,
      chart: {
        type: "comparison",
        groups: [
          {
            title: null,
            bars: weekComparisonBars(
              current.intakeMl,
              previous.intakeMl,
              formatMilliliters,
            ),
          },
        ],
        note: null,
      },
    };
  },
};

/** 1 日の平均の飲んだ量。先週と違うときは、そちらのカードで伝える */
const dailyIntake: HighlightCard<IntakeInput> = {
  kind: "waterDailyIntake",
  group: "habit",
  recordTypes: ["water"],
  evaluate({ totals, yesterday, weeks: [current, previous] }) {
    if (
      !current ||
      current.intakeMl === 0 ||
      (previous && isWeekChanged(current, previous))
    ) {
      return null;
    }
    return {
      recordedAt: current.latestAt,
      text: `飲んだ量は、1日平均${formatMilliliters(current.intakeMl)}です。`,
      chart: weekColumnChart(
        totals,
        recentPeriod(yesterday, DAYS_PER_WEEK),
        "intakeMl",
        current.intakeMl,
        null,
      ),
    };
  },
};

/** 水のハイライトのうち、飲んだ量から決めるもの */
export const WATER_INTAKE_HIGHLIGHTS = defineHighlightSet<IntakeInput>(
  ({ waterRecords }, { today }) => {
    const totals = toDailyTotals(waterRecords);
    if (totals.size === 0) {
      return null;
    }
    const yesterday = addDays(today, -1);
    return {
      totals,
      yesterday,
      weeks: [0, 1, 2, 3].map((weeksAgo) =>
        averageOfWeek(totals, recentPeriod(yesterday, DAYS_PER_WEEK, weeksAgo)),
      ),
    };
  },
  [yesterdayIntake, intakeTrend, weekIntakeChanged, dailyIntake],
);

/** 日ごとの飲んだ量。残量のない記録だけを除くと 1 日の合計が小さく見えるため、その日ごと除く */
function toDailyTotals(
  records: readonly HighlightWaterRecord[],
): DailyAmounts<WaterDay> {
  const recordsByDay = Map.groupBy(records, ({ occurredAt }) =>
    localDateKey(getNaiveLocalDateParts(occurredAt)),
  );
  return new Map(
    [...recordsByDay].flatMap(([day, ofDay]) => {
      const intakes = ofDay.flatMap(
        ({ estimatedIntakeMl }) => estimatedIntakeMl ?? [],
      );
      if (intakes.length < ofDay.length) {
        return [];
      }
      return [
        [
          day,
          {
            intakeMl: intakes.reduce((sum, intake) => sum + intake, 0),
            hasSpill: ofDay.some(({ hasSpill }) => hasSpill),
            latestAt: latestOf(ofDay.map(({ occurredAt }) => occurredAt)),
          },
        ],
      ];
    }),
  );
}

function averageOfWeek(
  totals: DailyAmounts<WaterDay>,
  week: Period,
): WaterWeek | null {
  const days = recordedDaysOfWeek(totals, week);
  return (
    days && {
      intakeMl: averageAmount(days.map(({ intakeMl }) => intakeMl)),
      latestAt: latestOf(days.map(({ latestAt }) => latestAt)),
    }
  );
}

function isWeekChanged(current: WaterWeek, previous: WaterWeek): boolean {
  return isChangedBy(0.1, current.intakeMl, previous.intakeMl);
}
