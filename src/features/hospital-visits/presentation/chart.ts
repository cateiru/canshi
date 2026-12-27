import type { HospitalVisit } from "@/db/schema";
import { splitDateTimeUtc } from "@/features/shared/datetime";

export type HospitalVisitCalendarDatum = {
  day: string;
  value: number;
};

/**
 * listHospitalVisits() の結果を、Nivo の Calendar グラフ用に
 * 「日付ごとの通院回数」の形式へ変換する。
 */
export function toHospitalVisitCalendarData(
  visits: Pick<HospitalVisit, "visitedAt">[],
): HospitalVisitCalendarDatum[] {
  const countByDay = new Map<string, number>();
  for (const visit of visits) {
    const { date: day } = splitDateTimeUtc(visit.visitedAt);
    countByDay.set(day, (countByDay.get(day) ?? 0) + 1);
  }

  return [...countByDay.entries()]
    .map(([day, value]) => ({ day, value }))
    .sort((a, b) => (a.day < b.day ? -1 : 1));
}

export type CalendarDateRange = { from: string; to: string };

/** 今日を終端とする直近1年分の日付範囲を返す */
export function getLastYearRange(now: Date): CalendarDateRange {
  const { date: to } = splitDateTimeUtc(now);
  const from = new Date(now);
  from.setUTCFullYear(from.getUTCFullYear() - 1);
  from.setUTCDate(from.getUTCDate() + 1);
  return { from: splitDateTimeUtc(from).date, to };
}
