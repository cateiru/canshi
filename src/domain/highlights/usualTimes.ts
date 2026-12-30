import type { LocalDate } from "@/domain/notifications/rules/localDate";
import { findTimeClusters, isInPeriod, recentPeriod } from "./calculations";
import type { HighlightContent } from "./definition";
import { formatAroundTimeRange, formatClockTimes } from "./labels";

/** 「多め」と伝える時間帯に入っていてほしい、記録の割合 */
const MIN_CLUSTER_SHARE = 0.5;
/** 「多め」と伝える時間帯に要る、記録のある日の数。1 日に何度もした日だけで決めない */
const MIN_CLUSTER_DAYS = 3;

/**
 * 記録の多い時間帯を伝えるカードの中身。きょうまでの `days` 日の記録から決める。`ats` は記録の日時で、古い順に渡す。
 * 記録が `minRecords` 回に満たないときと、2 時間以内の時間帯にまとまっていないときは null
 */
export function usualTimeContent(
  ats: readonly Date[],
  today: LocalDate,
  { days, minRecords }: { days: number; minRecords: number },
): HighlightContent | null {
  const period = recentPeriod(today, days);
  const recent = ats.filter((at) => isInPeriod(at, period));
  const clusters = findTimeClusters(
    recent,
    MIN_CLUSTER_SHARE,
    MIN_CLUSTER_DAYS,
  ).sort((a, b) => a.fromMinutes - b.fromMinutes);
  if (recent.length < minRecords || clusters.length === 0) {
    return null;
  }
  const times = clusters.map(({ fromMinutes, toMinutes }) =>
    formatAroundTimeRange(fromMinutes, toMinutes),
  );
  return {
    recordedAt: recent[recent.length - 1],
    text: `${times.join("と、")}が多めです。`,
    chart: { type: "time", times: formatClockTimes(recent) },
  };
}
