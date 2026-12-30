import {
  compareLocalDate,
  diffDays,
  getNaiveLocalDateParts,
  localDateToUtcMidnight,
} from "@/domain/notifications/rules/localDate";
import { countBar, daysBar } from "../../bars";
import {
  distinctDays,
  isInPeriod,
  markDays,
  type Period,
  recentPeriod,
  toDays,
  usualInterval,
} from "../../calculations";
import {
  defineHighlightSet,
  type HighlightCard,
  type HighlightContent,
} from "../../definition";
import { formatCount } from "../../labels";
import { recordedDaysContent } from "../../recordedDays";
import type { HighlightVomitRecord } from "../../sources";
import { DAYS_PER_WEEK } from "../../weeklyAmounts";

/** 前と比べる日数・血や異物が混じっていたことを伝える日数 */
const RECENT_DAYS = 30;

/** 7 日で何度もあったと伝えるのに要る回数 */
const MIN_WEEK_COUNT = 3;
/** 前の 30 日と違うと伝えるのに要る、回数の差 */
const MIN_COUNT_DIFFERENCE = 2;
/** 最後の嘔吐からの日数を伝えるのをやめる日数。昔の間隔と比べ続けない */
const ELAPSED_SHOWN_DAYS = 365;

/*
 * 「この7日」「この30日」は、きょうを含める。毎日あることではないため、途中のきょうを入れても少なくは見えず、
 * あったその日に伝えられる
 */
type RecentInput = {
  /** すべての記録。古い順で、1 つ以上ある */
  records: readonly HighlightVomitRecord[];
  latestAt: Date;
  /** きょうまでの 7 日 */
  week: Period;
  /** `week` の記録の日時。古い順 */
  weekAts: readonly Date[];
  /** この 30 日の回数 */
  count: number;
  /** その前の 30 日の回数。記録を始めてから 60 日たっておらず、比べられないときは null */
  previousCount: number | null;
};

/** 前の 30 日より増えた */
const countIncreased: HighlightCard<RecentInput> = {
  kind: "vomitCountIncreased",
  group: "attention",
  recordTypes: ["vomit"],
  evaluate: (input) =>
    countChangeContent(input, (difference) => difference > 0),
};

/** この 7 日で何度もあった */
const frequentWeek: HighlightCard<RecentInput> = {
  kind: "vomitFrequentWeek",
  group: "attention",
  recordTypes: ["vomit"],
  evaluate({ latestAt, week, weekAts }) {
    if (weekAts.length < MIN_WEEK_COUNT) {
      return null;
    }
    return {
      recordedAt: latestAt,
      text: `この${formatCount(DAYS_PER_WEEK, "日")}で${formatCount(weekAts.length, "回")}ありました。`,
      chart: { type: "weekday", days: markDays(week, weekAts), mark: "fill" },
    };
  },
};

/** 血が混じっていた */
const blood: HighlightCard<RecentInput> = {
  kind: "vomitBlood",
  group: "attention",
  recordTypes: ["vomit"],
  evaluate: ({ records }, { today }) =>
    recordedDaysContent(
      "血が混じった嘔吐",
      occurredAtsOf(records.filter(({ hasBlood }) => hasBlood)),
      today,
      RECENT_DAYS,
    ),
};

/** 異物が混じっていた */
const foreignObject: HighlightCard<RecentInput> = {
  kind: "vomitForeignObject",
  group: "attention",
  recordTypes: ["vomit"],
  evaluate: ({ records }, { today }) =>
    recordedDaysContent(
      "異物が混じった嘔吐",
      occurredAtsOf(records.filter(({ hasForeignObject }) => hasForeignObject)),
      today,
      RECENT_DAYS,
    ),
};

/** 前の 30 日より減った */
const countDecreased: HighlightCard<RecentInput> = {
  kind: "vomitCountDecreased",
  group: "difference",
  recordTypes: ["vomit"],
  evaluate: (input) =>
    countChangeContent(input, (difference) => difference < 0),
};

/** 最後の嘔吐から、ふだんの間隔より長くたっている */
const elapsed: HighlightCard<RecentInput> = {
  kind: "vomitElapsed",
  group: "difference",
  recordTypes: ["vomit"],
  evaluate({ records, latestAt, weekAts }, { today }) {
    // 1 日に何度も吐いた日で間隔が短くならないよう、同じ日は 1 回とみなす
    const interval = usualInterval(
      distinctDays(occurredAtsOf(records)).map(localDateToUtcMidnight),
    );
    if (
      interval === null ||
      // 続けて吐いたあとは、ふだんの間隔も短い。「この7日で3回」のそばで、落ち着いたようには伝えない
      weekAts.length >= MIN_WEEK_COUNT
    ) {
      return null;
    }
    const usualDays = toDays(interval);
    const elapsedDays = diffDays(today, getNaiveLocalDateParts(latestAt));
    if (elapsedDays <= usualDays || elapsedDays >= ELAPSED_SHOWN_DAYS) {
      return null;
    }
    return {
      recordedAt: latestAt,
      text: `最後の嘔吐から、${formatCount(elapsedDays, "日")}たちました。`,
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

/** 嘔吐のハイライトのうち、最近の回数と、最後の記録からの日数で決めるもの */
export const VOMIT_RECENT_HIGHLIGHTS = defineHighlightSet<RecentInput>(
  ({ vomitRecords }, { today }) => {
    const ats = occurredAtsOf(vomitRecords);
    const latestAt = ats.at(-1);
    if (!latestAt) {
      return null;
    }
    const atsIn = (period: Period) =>
      ats.filter((at) => isInPeriod(at, period));
    const week = recentPeriod(today, DAYS_PER_WEEK);
    const previousPeriod = recentPeriod(today, RECENT_DAYS, 1);
    // 前の 30 日の途中から記録を始めたときは、少ないのか、まだ記録していなかったのかがわからない
    const isComparable =
      compareLocalDate(getNaiveLocalDateParts(ats[0]), previousPeriod.from) <=
      0;
    return {
      records: vomitRecords,
      latestAt,
      week,
      weekAts: atsIn(week),
      count: atsIn(recentPeriod(today, RECENT_DAYS)).length,
      previousCount: isComparable ? atsIn(previousPeriod).length : null,
    };
  },
  [countIncreased, frequentWeek, blood, foreignObject, countDecreased, elapsed],
);

/** この 30 日の回数を、その前の 30 日と比べるカードの中身。差が小さいときと、`isTarget` でないときは null */
function countChangeContent(
  { latestAt, count, previousCount }: RecentInput,
  isTarget: (difference: number) => boolean,
): HighlightContent | null {
  if (previousCount === null) {
    return null;
  }
  const difference = count - previousCount;
  if (Math.abs(difference) < MIN_COUNT_DIFFERENCE || !isTarget(difference)) {
    return null;
  }
  const days = formatCount(RECENT_DAYS, "日");
  return {
    recordedAt: latestAt,
    text: `前の${days}より${formatCount(Math.abs(difference), "回")}${difference > 0 ? "増えて" : "減って"}います。`,
    chart: {
      type: "comparison",
      groups: [
        {
          title: null,
          bars: [
            countBar(`この${days}`, count, true),
            countBar(`前の${days}`, previousCount, false),
          ],
        },
      ],
      note: null,
    },
  };
}

function occurredAtsOf(records: readonly HighlightVomitRecord[]): Date[] {
  return records.map(({ occurredAt }) => occurredAt);
}
