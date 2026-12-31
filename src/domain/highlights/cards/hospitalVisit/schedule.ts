import { calculateAge } from "@/domain/cats/age";
import { isVaccineVisitReason } from "@/domain/hospital-visits/vaccineVisit";
import {
  addMonths,
  diffDays,
  getNaiveLocalDateParts,
  type LocalDate,
  localDateKey,
  localDateToUtcMidnight,
} from "@/domain/notifications/rules/localDate";
import { splitDateTimeUtc } from "@/shared/datetime";
import { defineHighlightSet, type HighlightCard } from "../../definition";
import { formatCount, formatMonthDay } from "../../labels";
import type { HighlightHospitalVisit } from "../../sources";

/** 予約の日を過ぎたことを、次の日から伝える日数 */
const OVERDUE_SHOWN_DAYS = 14;
/** 予約より早く行ったとみなす、予約の日までの日数 */
const EARLY_VISIT_DAYS = 7;
/** 次の通院を伝える、予約の日までの日数 */
const UPCOMING_DAYS = 30;
/** 進み具合の線にする日数の上限。これより長いと、月と日だけでは年がわからない */
const MAX_CHART_DAYS = 365;

const MONTHS_PER_YEAR = 12;
/** ワクチンの接種からの月数を、伝え始める月数 */
const VACCINE_SHOWN_FROM = 6;
/** ワクチンの接種からの月数を、伝えるのをやめる月数。3 年ごとに接種する猫に、出し続けないため */
const VACCINE_SHOWN_UNTIL = MONTHS_PER_YEAR + 3;

type ScheduleInput = {
  /** 通院の記録。古い順 */
  visits: readonly HighlightHospitalVisit[];
  /** 次回の予約。日時の早い順 */
  bookings: readonly Booking[];
};

type Booking = {
  at: Date;
  day: LocalDate;
  /** 予約を書いた通院の日時 */
  bookedAt: Date;
  bookedDay: LocalDate;
};

/** 予約の日を過ぎたのに、通院の記録がない */
const overdue: HighlightCard<ScheduleInput> = {
  kind: "hospitalVisitOverdue",
  group: "attention",
  recordTypes: ["hospitalVisit"],
  evaluate({ visits, bookings }, { today }) {
    const booking = bookings.findLast((booking) => {
      const elapsedDays = diffDays(today, booking.day);
      return (
        elapsedDays >= 1 &&
        elapsedDays <= OVERDUE_SHOWN_DAYS &&
        !isVisited(booking, visits)
      );
    });
    if (!booking) {
      return null;
    }
    return {
      recordedAt: booking.bookedAt,
      text: `予約の日を${formatCount(diffDays(today, booking.day), "日")}過ぎましたが、通院の記録がありません。`,
      chart: {
        type: "list",
        items: [
          {
            label: "次回の予約",
            valueText: formatMonthDay(booking.day),
            isEmphasized: true,
          },
        ],
      },
    };
  },
};

/** もうすぐ次の通院の日になる */
const upcoming: HighlightCard<ScheduleInput> = {
  kind: "hospitalVisitUpcoming",
  group: "milestone",
  recordTypes: ["hospitalVisit"],
  evaluate({ bookings }, { today, clock }) {
    // 予約の前に通院の記録があっても、急な通院かもしれない。まだ有効な予約を隠さないよう、そのまま伝える
    // 予約の時刻ちょうどは、まだ過ぎていないとみなす
    const booking = bookings.find(
      ({ at }) => !clock.hasPassed(new Date(at.getTime() + 1)),
    );
    if (!booking) {
      return null;
    }
    const { at, day, bookedAt, bookedDay } = booking;
    const restDays = diffDays(day, today);
    if (restDays > UPCOMING_DAYS) {
      return null;
    }
    const { time } = splitDateTimeUtc(at);
    const totalDays = diffDays(day, bookedDay);
    return {
      recordedAt: bookedAt,
      text:
        restDays === 0
          ? `次の通院は、きょうの${time}です。`
          : `次の通院は${formatMonthDay(day)}、あと${formatCount(restDays, "日")}です。`,
      chart:
        totalDays > 0 && totalDays < MAX_CHART_DAYS
          ? {
              type: "progress",
              startLabel: formatMonthDay(bookedDay),
              currentLabel: "きょう",
              endLabel: `${formatMonthDay(day)} ${time}`,
              progress: diffDays(today, bookedDay) / totalDays,
            }
          : null,
    };
  },
};

/** 前回のワクチンの接種から、半年以上たった */
const vaccineElapsed: HighlightCard<ScheduleInput> = {
  kind: "hospitalVisitVaccineElapsed",
  group: "milestone",
  recordTypes: ["hospitalVisit"],
  evaluate({ visits }, { today }) {
    const latest = visits.findLast(({ reason }) =>
      isVaccineVisitReason(reason),
    );
    if (!latest) {
      return null;
    }
    const day = getNaiveLocalDateParts(latest.visitedAt);
    const elapsedMonths = countMonths(day, today);
    if (
      elapsedMonths < VACCINE_SHOWN_FROM ||
      elapsedMonths >= VACCINE_SHOWN_UNTIL
    ) {
      return null;
    }
    return {
      recordedAt: latest.visitedAt,
      text: `ワクチン接種から、${formatMonths(elapsedMonths)}たちました。`,
      // 1 年を過ぎたら、線の終わりにする日がない
      chart:
        elapsedMonths < MONTHS_PER_YEAR
          ? {
              type: "progress",
              startLabel: formatMonthDay(day),
              currentLabel: "きょう",
              endLabel: "1年後",
              progress:
                diffDays(today, day) /
                diffDays(addMonths(day, MONTHS_PER_YEAR), day),
            }
          : null,
    };
  },
};

/** 通院のハイライトのうち、次回の予約とワクチンの接種から決めるもの */
export const HOSPITAL_VISIT_SCHEDULE_HIGHLIGHTS =
  defineHighlightSet<ScheduleInput>(
    ({ hospitalVisits: visits }) => ({
      visits,
      bookings: listBookings(visits),
    }),
    [overdue, upcoming, vaccineElapsed],
  );

/** 次回の予約を、日時の早い順に並べる。同じ日時なら、後の通院で書いたものを先にする */
function listBookings(visits: readonly HighlightHospitalVisit[]): Booking[] {
  return visits
    .flatMap(({ visitedAt, nextVisitAt }) =>
      // 受診した日時より前の予約も保存できる。書きまちがいなので、予約とみなさない
      nextVisitAt && nextVisitAt.getTime() > visitedAt.getTime()
        ? {
            at: nextVisitAt,
            day: getNaiveLocalDateParts(nextVisitAt),
            bookedAt: visitedAt,
            bookedDay: getNaiveLocalDateParts(visitedAt),
          }
        : [],
    )
    .sort(
      (a, b) =>
        a.at.getTime() - b.at.getTime() ||
        b.bookedAt.getTime() - a.bookedAt.getTime(),
    );
}

/**
 * 予約の分の通院の記録があるか。予約どおりの日でなくても、予約の 7 日前より後に記録があれば、行ったとみなす。
 * 予約を書いた通院と、同じ日に分けて書いた記録は除く
 */
function isVisited(
  { day, bookedDay }: Booking,
  visits: readonly HighlightHospitalVisit[],
): boolean {
  return visits.some(({ visitedAt }) => {
    const visitedDay = getNaiveLocalDateParts(visitedAt);
    return (
      diffDays(visitedDay, bookedDay) > 0 &&
      diffDays(day, visitedDay) <= EARLY_VISIT_DAYS
    );
  });
}

/** たった月数。1 か月に満たない日数は切り捨てる */
function countMonths(from: LocalDate, to: LocalDate): number {
  const { years, months } = calculateAge(
    localDateKey(from),
    localDateToUtcMidnight(to),
  );
  return years * MONTHS_PER_YEAR + months;
}

/** 「8ヶ月」「1年」「1年2ヶ月」 */
function formatMonths(count: number): string {
  const years = Math.floor(count / MONTHS_PER_YEAR);
  const months = count % MONTHS_PER_YEAR;
  return `${years > 0 ? `${years}年` : ""}${months > 0 ? `${months}ヶ月` : ""}`;
}
