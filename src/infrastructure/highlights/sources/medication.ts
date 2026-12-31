import { and, asc, count, eq, gte, isNull, lt, max, sql } from "drizzle-orm";
import {
  catIdsTable,
  groupByOwner,
  type RecordPageColumns,
  recordsInRangeQuery,
} from "@/db/recordPages";
import {
  medicationDoses as medicationDosesTable,
  medications as medicationsTable,
} from "@/db/schema";
import {
  ENDED_MEDICATION_DAYS,
  MEDICATION_DOSE_DAYS,
} from "@/domain/highlights/sources";
import {
  addDays,
  getNaiveLocalDateParts,
  localDateKey,
} from "@/domain/notifications/rules/localDate";
import {
  type HighlightSourceContext,
  highlightSource,
  recentDays,
} from "../source";

/** 投薬の記録を、猫ごとに読む列 */
export const MEDICATION_DOSE_COLUMNS: RecordPageColumns<
  typeof medicationDosesTable
> = {
  // 猫ごとのインデックスはないため、猫の薬からたどる。削除した薬の記録は含まない
  owner: ({ medicationId }, catId) =>
    sql`${medicationId} IN (
      SELECT ${medicationsTable.id} FROM ${medicationsTable}
      WHERE ${medicationsTable.catId} = ${catId} AND ${medicationsTable.deletedAt} IS NULL
    )`,
  at: ({ occurredAt }) => occurredAt,
};

/** 服薬予定。服薬歴に入ったものも含む */
export function medications({ db, catIds }: HighlightSourceContext) {
  return highlightSource(
    db
      .select({
        ownerId: sql<string>`cat_ids.value`,
        record: {
          id: medicationsTable.id,
          symptomId: medicationsTable.symptomId,
          name: medicationsTable.name,
          dosesPerDay: medicationsTable.dosesPerDay,
          startDate: medicationsTable.startDate,
          endDate: medicationsTable.endDate,
          archivedAt: medicationsTable.archivedAt,
        },
      })
      .from(catIdsTable(catIds))
      .innerJoin(
        medicationsTable,
        and(
          sql`${medicationsTable.catId} = cat_ids.value`,
          isNull(medicationsTable.deletedAt),
        ),
      )
      .orderBy(asc(medicationsTable.startDate), asc(medicationsTable.id)),
    (rows) => {
      const medicationsByCat = groupByOwner(rows);
      return (catId) => medicationsByCat.get(catId) ?? [];
    },
  );
}

/** きょうまでの、最近の投薬の記録。毎日増えるため、カードに要る日数だけを読む */
export function medicationDoses(context: HighlightSourceContext) {
  return highlightSource(
    recordsInRangeQuery(
      context.db,
      medicationDosesTable,
      context.catIds,
      recentDays(MEDICATION_DOSE_DAYS, context),
      ["medicationId", "occurredAt", "wasAdministered"],
      MEDICATION_DOSE_COLUMNS,
    ),
    (rows) => {
      const dosesByCat = groupByOwner(rows);
      return (catId) => dosesByCat.get(catId) ?? [];
    },
  );
}

/**
 * 最近終わった薬を、日ごとにあげた回数。何か月もあげていた薬の記録をすべて読み込まずに済むよう、SQL で日ごとに数える
 */
export function endedMedicationDays({
  db,
  catIds,
  now,
}: HighlightSourceContext) {
  const { id, endDate, startDate } = medicationsTable;
  const { occurredAt } = medicationDosesTable;
  const today = getNaiveLocalDateParts(now);
  const date = sql<string>`date(${occurredAt}, 'unixepoch')`;
  return highlightSource(
    db
      .select({
        ownerId: sql<string>`cat_ids.value`,
        record: {
          medicationId: id,
          date: date.as("date"),
          count: count().as("dose_count"),
          latestAt: sql<Date>`${max(occurredAt)}`
            .mapWith(occurredAt)
            .as("latest_at"),
        },
      })
      .from(catIdsTable(catIds))
      .innerJoin(
        medicationsTable,
        and(
          sql`${medicationsTable.catId} = cat_ids.value`,
          isNull(medicationsTable.deletedAt),
          gte(endDate, localDateKey(addDays(today, -ENDED_MEDICATION_DAYS))),
          lt(endDate, localDateKey(today)),
        ),
      )
      .innerJoin(
        medicationDosesTable,
        and(
          eq(medicationDosesTable.medicationId, id),
          isNull(medicationDosesTable.deletedAt),
          eq(medicationDosesTable.wasAdministered, true),
          sql`${date} BETWEEN ${startDate} AND ${endDate}`,
        ),
      )
      .groupBy(id, date),
    (rows) => {
      const daysByCat = groupByOwner(rows);
      return (catId) => daysByCat.get(catId) ?? [];
    },
  );
}
