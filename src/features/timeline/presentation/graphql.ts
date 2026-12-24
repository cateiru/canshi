import { brandWithType } from "@pothos/core";
import type { DateRange } from "@/db/dateRange";
import {
  mergeRecordPages,
  pageOfRecords,
  type RecordPageRequest,
} from "@/db/recordPages";
import type { Cat } from "@/db/schema";
import { brushingRecordRef } from "@/features/brushing-records/presentation/graphql";
import { catRef } from "@/features/cats/presentation/graphql";
import { cleaningRecordRef } from "@/features/cleaning/presentation/recordGraphql";
import { expenseRef } from "@/features/expenses/presentation/graphql";
import { feedingRecordRef } from "@/features/feeding-records/presentation/graphql";
import {
  type GraphqlBuilder,
  graphqlObjectRef,
} from "@/features/graphql/presentation/builder";
import {
  dateRangeArgs,
  TYPICAL_CHART_POINTS,
  toDateRange,
} from "@/features/graphql/presentation/dateRange";
import { graphqlLoader } from "@/features/graphql/presentation/loader";
import {
  connectionArgs,
  connectionComplexity,
  defineConnectionType,
  toRecordPageRequest,
} from "@/features/graphql/presentation/pagination";
import { hospitalVisitRef } from "@/features/hospital-visits/presentation/graphql";
import { medicationDoseRef } from "@/features/medications/presentation/doseGraphql";
import { memoRecordRef } from "@/features/memo-records/presentation/graphql";
import { poopRecordRef } from "@/features/poop-records/presentation/graphql";
import { shampooRecordRef } from "@/features/shampoo-records/presentation/graphql";
import { getNaiveUtcNow, splitDateTimeUtc } from "@/features/shared/datetime";
import { symptomRef } from "@/features/symptoms/presentation/graphql";
import { vomitRecordRef } from "@/features/vomit-records/presentation/graphql";
import { waterRecordRef } from "@/features/water-records/presentation/graphql";
import { weightRecordRef } from "@/features/weight-records/presentation/graphql";
import {
  listAnniversaries,
  type TimelineAdoptionRecord,
  type TimelineAnniversary,
  type TimelineBirthdayRecord,
  type TimelineMemorialRecord,
} from "../domain/anniversaries";
import {
  isTimelineAnniversaryType,
  TIMELINE_RECORD_TYPES,
  type TimelineAnniversaryType,
  type TimelineRecordType,
  type TimelineSourceType,
} from "../domain/timelineEntry";
import {
  countTimelineRecords,
  listTimelineRecordDates,
  listTimelineRecordPages,
  type TimelineRecord,
} from "../infrastructure/pageQueries";

/*
 * 猫のタイムライン。記録の種別ごとに 1 ページずつ読んで、新しい順の 1 ページにまとめる。
 * 画面と同じ内容だが、月で区切らず、カーソルで続けてさかのぼれる
 */

type TimelineItem = {
  id: string;
  type: TimelineRecordType;
  /** 並べるのに使う日時。記録では、記録した日時 */
  sortedAt: Date;
  record: TimelineRecord["record"] | TimelineAnniversary;
};

const timelineEntryRef = graphqlObjectRef<TimelineItem>("TimelineEntry");
const memorialRef =
  graphqlObjectRef<TimelineMemorialRecord>("TimelineMemorial");
const birthdayRef =
  graphqlObjectRef<TimelineBirthdayRecord>("TimelineBirthday");
const adoptionRef =
  graphqlObjectRef<TimelineAdoptionRecord>("TimelineAdoption");
const calendarDayRef = graphqlObjectRef<{
  date: string;
  types: TimelineRecordType[];
}>("TimelineCalendarDay");

/** エントリの種別ごとの、`record` の型 */
const RECORD_REFS = {
  memorial: memorialRef,
  birthday: birthdayRef,
  adoption: adoptionRef,
  feeding: feedingRecordRef,
  poop: poopRecordRef,
  weight: weightRecordRef,
  vomit: vomitRecordRef,
  water: waterRecordRef,
  shampoo: shampooRecordRef,
  brushing: brushingRecordRef,
  cleaning: cleaningRecordRef,
  symptom: symptomRef,
  medicationDose: medicationDoseRef,
  hospitalVisit: hospitalVisitRef,
  expense: expenseRef,
  memo: memoRecordRef,
} satisfies Record<TimelineRecordType, unknown>;

const pageLoader = graphqlLoader(
  (
    catIds,
    { type, page }: { type: TimelineSourceType; page: RecordPageRequest },
    { env },
  ) => listTimelineRecordPages(type, catIds, page, env.DB),
);

const countLoader = graphqlLoader(
  (
    catIds,
    { type, range }: { type: TimelineSourceType; range: DateRange },
    { env },
  ) => countTimelineRecords(type, catIds, range, env.DB),
);

const datesLoader = graphqlLoader(
  (
    catIds,
    { type, range }: { type: TimelineSourceType; range: DateRange },
    { env },
  ) => listTimelineRecordDates(type, catIds, range, env.DB),
);

/** 1 日にある種別の数の目安（クエリの上限を数えるのに使う） */
const TYPICAL_TYPES_PER_DAY = 3;

export function defineTimelineGraphql(builder: GraphqlBuilder) {
  const TimelineEntryTypeEnum = builder.enumType("TimelineEntryType", {
    description:
      "タイムラインに出すものの種別。MEMORIAL・BIRTHDAY・ADOPTION は、記録ではなく、猫のプロフィールから求める記念日",
    // DB の値ではなく `medicationDose` のような名前のため、`graphqlEnumValues` は使えない
    values: Object.fromEntries(
      TIMELINE_RECORD_TYPES.map((type) => [
        type.replace(/[A-Z]/g, "_$&").toUpperCase(),
        { value: type },
      ]),
    ),
  });

  builder.objectType(memorialRef(builder), {
    description: "メモリーへ移した日",
    fields: (t) => ({ date: t.expose("date", { type: "LocalDate" }) }),
  });
  builder.objectType(birthdayRef(builder), {
    description:
      "生まれた日・誕生日。1 歳未満は、毎月の生まれた日と同じ日も含む",
    fields: (t) => ({
      date: t.expose("date", { type: "LocalDate" }),
      ageMonths: t.exposeInt("ageMonths", {
        description:
          "生まれてからの月数。0 は生まれた日、12 の倍数は毎年の誕生日",
      }),
    }),
  });
  builder.objectType(adoptionRef(builder), {
    description: "お迎えした日・お迎え記念日",
    fields: (t) => ({
      date: t.expose("date", { type: "LocalDate" }),
      years: t.exposeInt("years", {
        description: "お迎えしてからの年数。0 はお迎えした日",
      }),
    }),
  });
  const TimelineRecordUnion = builder.unionType("TimelineRecord", {
    description: "タイムラインに出す記録・記念日の中身",
    types: Object.values(RECORD_REFS).map((ref) => ref(builder)),
  });

  builder.objectType(timelineEntryRef(builder), {
    description: "タイムラインの 1 件",
    fields: (t) => ({
      id: t.exposeID("id", {
        description:
          "記録では record の ID と同じ。記念日では、猫と日付で決まる",
      }),
      type: t.expose("type", { type: TimelineEntryTypeEnum }),
      occurredDate: t.field({
        type: "LocalDate",
        description: "記録・記念日の日付",
        resolve: ({ sortedAt }) => splitDateTimeUtc(sortedAt).date,
      }),
      occurredTime: t.field({
        type: "LocalTime",
        nullable: true,
        description: "記録の時刻。記念日では null",
        resolve: ({ type, sortedAt }) =>
          isTimelineAnniversaryType(type)
            ? null
            : splitDateTimeUtc(sortedAt).time,
      }),
      record: t.field({
        type: TimelineRecordUnion,
        description: "中身。型は type で決まる",
        resolve: ({ type, record }) => {
          brandWithType(record, RECORD_REFS[type](builder));
          return record as never;
        },
      }),
    }),
  });

  const connection = defineConnectionType(
    builder,
    "TimelineEntry",
    timelineEntryRef(builder),
    ({ sortedAt }) => sortedAt,
  );
  const typesArg = builder.args((t) => ({
    types: t.field({
      type: [TimelineEntryTypeEnum],
      description: "この種別だけを読む。省略すると、すべての種別",
    }),
  }));

  builder.objectFields(catRef(builder), (t) => ({
    timeline: t.field({
      type: connection,
      description:
        "タイムライン。記録と記念日の、新しい順。同じ日の中では、記念日を先頭にする。日付を残さないメモは含まない。メモリーへ移した猫は、メモリーへ移した日までを返す。to を省略すると、記念日は今日までのものだけを返す",
      args: {
        ...connectionArgs(builder),
        ...dateRangeArgs(builder),
        ...typesArg,
      },
      complexity: connectionComplexity,
      resolve: async (cat, args, ctx) => {
        const range = toDateRange(args);
        const page = { ...toRecordPageRequest(args), range };
        const { sourceTypes, anniversaries } = selectTypes(cat, args);
        const pages = await Promise.all(
          sourceTypes.map(async (type) => {
            const loaded = await pageLoader(ctx, { type, page }).load(cat.id);
            if (!loaded) {
              throw new Error("タイムラインのページを読めませんでした");
            }
            return { ...loaded, items: loaded.items.map(toRecordItem) };
          }),
        );
        return {
          ...mergeRecordPages(
            [...pages, pageOfRecords(anniversaries, page, positionOf)],
            page,
            positionOf,
          ),
          countTotal: async () => {
            const counts = await Promise.all(
              sourceTypes.map((type) =>
                countLoader(ctx, { type, range }).load(cat.id),
              ),
            );
            return counts.reduce<number>(
              (total, count) => total + (count ?? 0),
              anniversaries.length,
            );
          },
        };
      },
    }),
    timelineCalendar: t.field({
      type: [calendarDayRef(builder)],
      description:
        "タイムラインのカレンダー。期間内の、記録・記念日のある日だけを古い順に返す。含むものは timeline と同じ",
      args: { ...dateRangeArgs(builder), ...typesArg },
      complexity: { field: 1, multiplier: TYPICAL_CHART_POINTS },
      resolve: async (cat, args, ctx) => {
        const range = toDateRange(args);
        const { sourceTypes, anniversaries } = selectTypes(cat, args);
        const days = [
          ...anniversaries.map(({ type, sortedAt }) => ({
            type,
            dates: [splitDateTimeUtc(sortedAt).date],
          })),
          ...(await Promise.all(
            sourceTypes.map(async (type) => ({
              type,
              dates:
                (await datesLoader(ctx, { type, range }).load(cat.id)) ?? [],
            })),
          )),
        ];
        const typesByDate = new Map<string, Set<TimelineRecordType>>();
        for (const { type, dates } of days) {
          for (const date of dates) {
            const types = typesByDate.get(date) ?? new Set();
            typesByDate.set(date, types.add(type));
          }
        }
        return [...typesByDate]
          .sort(([a], [b]) => (a < b ? -1 : 1))
          .map(([date, types]) => ({
            date,
            types: TIMELINE_RECORD_TYPES.filter((type) => types.has(type)),
          }));
      },
    }),
  }));

  builder.objectType(calendarDayRef(builder), {
    description: "記録・記念日のある日",
    fields: (t) => ({
      date: t.expose("date", { type: "LocalDate" }),
      types: t.expose("types", {
        type: [TimelineEntryTypeEnum],
        description: "その日にある種別（重複なし）。記念日が先頭",
        complexity: { field: 1, multiplier: TYPICAL_TYPES_PER_DAY },
      }),
    }),
  });
}

type TimelineArgs = {
  from?: string | null;
  to?: string | null;
  types?: readonly TimelineRecordType[] | null;
};

/** 引数の種別を、D1 から読む記録の種別と、期間内の記念日に分ける */
function selectTypes(
  cat: Cat,
  { from = null, to = null, types }: TimelineArgs,
) {
  const isIncluded = (type: TimelineRecordType) =>
    types == null || types.includes(type);
  const today = splitDateTimeUtc(getNaiveUtcNow()).date;
  return {
    sourceTypes: TIMELINE_RECORD_TYPES.filter(
      (type): type is TimelineSourceType =>
        !isTimelineAnniversaryType(type) && isIncluded(type),
    ),
    anniversaries: listAnniversaries(cat, { from, to }, today)
      .filter(({ type }) => isIncluded(type))
      .map((record) => toAnniversaryItem(cat, record)),
  };
}

function toRecordItem({
  id,
  type,
  occurredAt,
  record,
}: TimelineRecord): TimelineItem {
  return { id, type, sortedAt: occurredAt, record };
}

/**
 * 記念日を並べる時刻。記念日は時刻を持たないため、その日の記録より先頭になる、1 日の終わりの時刻にする。
 * 同じ日の記念日も、画面と同じ順（お迎え・誕生日・メモリー）に並べる
 */
const ANNIVERSARY_SORT_TIMES: Record<TimelineAnniversaryType, string> = {
  adoption: "23:59:59",
  birthday: "23:59:58",
  memorial: "23:59:57",
};

function toAnniversaryItem(
  cat: Cat,
  record: TimelineAnniversary,
): TimelineItem {
  const { type, date } = record;
  return {
    id: `${cat.id}-${type}-${date}`,
    type,
    sortedAt: new Date(`${date}T${ANNIVERSARY_SORT_TIMES[type]}Z`),
    record,
  };
}

function positionOf({ id, sortedAt }: TimelineItem) {
  return { id, occurredAt: sortedAt };
}
