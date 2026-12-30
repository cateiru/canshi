import { findTimeClusters, isInPeriod, recentPeriod } from "../../calculations";
import { defineHighlightSet, type HighlightCard } from "../../definition";
import { formatAroundTimeRange, formatClockTimes } from "../../labels";

/** ふだんの時刻を決めるのに使う日数 */
const USUAL_TIME_DAYS = 14;
/** ふだんの時刻を決めるのに要る、記録の数 */
const MIN_TIMED_RECORDS = 7;
/** 「多め」と伝える時間帯に入っていてほしい、記録の割合 */
const MIN_CLUSTER_SHARE = 0.5;
/** 「多め」と伝える時間帯に要る、記録のある日の数。1 日に何度もした日だけで決めない */
const MIN_CLUSTER_DAYS = 3;

/** うんちの多い時間帯。きょうまでの 14 日間の記録の日時（古い順）から決める */
const usualTime: HighlightCard<readonly Date[]> = {
  kind: "poopUsualTime",
  group: "habit",
  recordTypes: ["poop"],
  evaluate(ats) {
    const clusters = findTimeClusters(ats, MIN_CLUSTER_SHARE)
      .filter(({ dayCount }) => dayCount >= MIN_CLUSTER_DAYS)
      .sort((a, b) => a.fromMinutes - b.fromMinutes);
    if (ats.length < MIN_TIMED_RECORDS || clusters.length === 0) {
      return null;
    }
    const times = clusters.map(({ fromMinutes, toMinutes }) =>
      formatAroundTimeRange(fromMinutes, toMinutes),
    );
    return {
      recordedAt: ats[ats.length - 1],
      text: `${times.join("と、")}が多めです。`,
      chart: { type: "time", times: formatClockTimes(ats) },
    };
  },
};

/** うんちのハイライトのうち、時刻から決めるもの */
export const POOP_TIME_HIGHLIGHTS = defineHighlightSet<readonly Date[]>(
  ({ poopRecords }, { today }) => {
    const period = recentPeriod(today, USUAL_TIME_DAYS);
    return poopRecords
      .map(({ occurredAt }) => occurredAt)
      .filter((at) => isInPeriod(at, period));
  },
  [usualTime],
);
