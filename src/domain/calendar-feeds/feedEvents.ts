import type {
  Cat,
  CleaningTarget,
  HospitalVisit,
  Medication,
} from "@/db/schema";
import { calculateNextDueAt } from "@/domain/cleaning/calculations";
import {
  getNaiveUtcNow,
  naiveUtcToInstant,
  splitDateTimeUtc,
} from "@/features/shared/datetime";
import { type CalendarEvent, formatUtcDateTime } from "./icalendar";

/*
 * カレンダーの購読 URL で読める予定。ユーザーが参照できるねこ（メモリーへ移したねこを除く）の
 * 掃除・通院・服薬の予定と誕生日を、カレンダーの予定にする。
 *
 * カレンダーアプリ（Google カレンダーなど）へ渡す情報は、ねこの名前と予定の名前にとどめ、
 * 通院の理由などの詳しい記録は載せない。予定にはアプリのページの URL を添える
 */

/** フィードに載せる予定の元になるデータ（`src/features/calendar-feeds/infrastructure/queries.ts` の `listCalendarFeedSources`） */
export type CalendarFeedSources = {
  cats: Pick<Cat, "id" | "name" | "birthDate" | "birthDatePrecision">[];
  /** 有効な掃除対象と、最後に実施した日時（naive UTC。未実施なら null） */
  cleaningTargets: (Pick<
    CleaningTarget,
    "id" | "catId" | "name" | "frequencyValue" | "frequencyUnit"
  > & { lastPerformedAt: Date | null })[];
  /** 削除していない通院記録の、次回の受診予定（naive UTC） */
  hospitalVisits: (Pick<HospitalVisit, "catId"> & { nextVisitAt: Date })[];
  /** 削除していない服薬予定 */
  medications: Pick<
    Medication,
    "id" | "catId" | "name" | "startDate" | "endDate" | "archivedAt"
  >[];
};

/** カレンダーアプリに表示するカレンダーの名前 */
export const CALENDAR_FEED_NAME = "CANSHI";

/**
 * カレンダーアプリに伝える、読み直す間隔（分）。目安で、どれだけ従うかはアプリによる
 * （Google カレンダーは数時間〜1 日ほどの間隔で読み直す）
 */
export const CALENDAR_FEED_REFRESH_MINUTES = 60;

/** 予定の ID の後ろに付けるドメイン。ほかのカレンダーの予定と重ならないようにする */
const UID_DOMAIN = "canshi.app";

function uid(kind: string, id: string): string {
  return `${kind}-${id}@${UID_DOMAIN}`;
}

/** `YYYY-MM-DD` の翌日 */
function nextDate(date: string): string {
  const next = new Date(`${date}T00:00:00.000Z`);
  next.setUTCDate(next.getUTCDate() + 1);
  return next.toISOString().slice(0, 10);
}

/** 1 日だけの終日の予定の開始と終わり（終わりはその日を含まない翌日） */
function allDay(date: string): Pick<CalendarEvent, "start" | "end"> {
  return {
    start: { kind: "date", date },
    end: { kind: "date", date: nextDate(date) },
  };
}

/**
 * 掃除対象の次回の予定日を、終日の予定にする。予定は掃除対象ごとに 1 つで、実施すると次の予定日へ動く。
 * 一度も実施していない対象は予定日を求められないため出さない。予定日を過ぎても実施していなければ、
 * 過ぎた予定日のまま残す。対象ごとの通知時刻は使わない（時刻どおりに知らせるのはアプリの通知に任せる）
 */
function cleaningEvents(
  sources: CalendarFeedSources,
  catNames: Map<string, string>,
  origin: string,
): CalendarEvent[] {
  return sources.cleaningTargets.flatMap((target) => {
    const catName = catNames.get(target.catId);
    const nextDueAt = calculateNextDueAt(
      target.lastPerformedAt,
      target.frequencyValue,
      target.frequencyUnit,
    );
    if (catName == null || nextDueAt == null) {
      return [];
    }
    return [
      {
        uid: uid("cleaning", target.id),
        summary: `${catName}の${target.name}のお手入れ`,
        url: `${origin}/cats/${target.catId}/cleaning/targets/${target.id}/records`,
        ...allDay(splitDateTimeUtc(nextDueAt).date),
      },
    ];
  });
}

/**
 * 通院記録の次回の受診予定のうち、今日（日本時間）以降のものを、時刻のある予定にする。
 * 終わりの時刻は記録していないため付けない。過ぎた予定は、実際に受診したかが分からないため出さない。
 * 同じねこの同じ日時の予定が複数の記録にあれば 1 つにまとめる
 */
function hospitalVisitEvents(
  sources: CalendarFeedSources,
  catNames: Map<string, string>,
  origin: string,
  today: string,
): CalendarEvent[] {
  const events = new Map<string, CalendarEvent>();
  for (const visit of sources.hospitalVisits) {
    const catName = catNames.get(visit.catId);
    if (catName == null || splitDateTimeUtc(visit.nextVisitAt).date < today) {
      continue;
    }
    const start = naiveUtcToInstant(visit.nextVisitAt);
    const id = `${visit.catId}-${formatUtcDateTime(start)}`;
    events.set(id, {
      uid: uid("hospital-visit", id),
      summary: `${catName}の通院`,
      url: `${origin}/cats/${visit.catId}/hospital-visits`,
      start: { kind: "dateTime", at: start },
    });
  }
  return [...events.values()];
}

/**
 * 服薬中の服薬予定を、開始日から終了予定日までの終日の予定にする。アプリで服用中として表示するもの
 * （服薬歴へ移していない）のうち、終了予定日のあるものだけにする。終了予定日のないものは期間が
 * 決まらないため出さない
 */
function medicationEvents(
  sources: CalendarFeedSources,
  catNames: Map<string, string>,
  origin: string,
  today: string,
): CalendarEvent[] {
  return sources.medications.flatMap((medication) => {
    const catName = catNames.get(medication.catId);
    if (
      catName == null ||
      medication.archivedAt != null ||
      medication.endDate == null ||
      medication.endDate < today
    ) {
      return [];
    }
    return [
      {
        uid: uid("medication", medication.id),
        summary: `${catName}の服薬（${medication.name}）`,
        url: `${origin}/cats/${medication.catId}/medications`,
        start: { kind: "date", date: medication.startDate },
        end: { kind: "date", date: nextDate(medication.endDate) },
      },
    ];
  });
}

/**
 * 誕生日を、毎年繰り返す終日の予定にする。生年月日を日まで登録したねこだけにする（年・年月だけの
 * ときは補った 1 月・1 日になり、本当の誕生日ではないため）。2/29 生まれは、うるう年でない年は
 * 2/28 にする（誕生日の通知と同じ）
 */
function birthdayEvents(
  sources: CalendarFeedSources,
  origin: string,
): CalendarEvent[] {
  return sources.cats.flatMap((cat) => {
    if (cat.birthDate == null || cat.birthDatePrecision !== "day") {
      return [];
    }
    return [
      {
        uid: uid("birthday", cat.id),
        summary: `${cat.name}の誕生日`,
        url: `${origin}/cats/${cat.id}`,
        ...allDay(cat.birthDate),
        rrule: cat.birthDate.endsWith("-02-29")
          ? "FREQ=YEARLY;BYMONTH=2;BYMONTHDAY=-1"
          : "FREQ=YEARLY",
      },
    ];
  });
}

/**
 * フィードに載せる予定を作る。`origin` は予定に添えるアプリのページの URL のオリジン、`now` は今の
 * 実際の日時。メモリーへ移したねこの予定は `sources.cats` に含まれないため出さない
 */
export function buildCalendarFeedEvents(
  sources: CalendarFeedSources,
  origin: string,
  now: Date,
): CalendarEvent[] {
  const catNames = new Map(sources.cats.map((cat) => [cat.id, cat.name]));
  const today = splitDateTimeUtc(getNaiveUtcNow(now)).date;
  return [
    ...cleaningEvents(sources, catNames, origin),
    ...hospitalVisitEvents(sources, catNames, origin, today),
    ...medicationEvents(sources, catNames, origin, today),
    ...birthdayEvents(sources, origin),
  ];
}
