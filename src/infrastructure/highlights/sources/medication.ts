import { and, asc, isNull, sql } from "drizzle-orm";
import {
  catIdsTable,
  groupByOwner,
  recordsInRangeQuery,
} from "@/db/recordPages";
import {
  medicationDoses as medicationDosesTable,
  medications as medicationsTable,
} from "@/db/schema";
import { MEDICATION_DOSE_DAYS } from "@/domain/highlights/sources";
import {
  type HighlightSourceContext,
  highlightSource,
  recentDays,
} from "../source";

/** 服薬予定。服薬歴に入ったものも含む */
export function medications({ db, catIds }: HighlightSourceContext) {
  return highlightSource(
    db
      .select({
        ownerId: sql<string>`cat_ids.value`,
        record: {
          id: medicationsTable.id,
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
      {
        // 猫ごとのインデックスはないため、猫の薬からたどる。削除した薬の記録は含まない
        owner: ({ medicationId }, catId) =>
          sql`${medicationId} IN (
            SELECT ${medicationsTable.id} FROM ${medicationsTable}
            WHERE ${medicationsTable.catId} = ${catId} AND ${medicationsTable.deletedAt} IS NULL
          )`,
        at: ({ occurredAt }) => occurredAt,
      },
    ),
    (rows) => {
      const dosesByCat = groupByOwner(rows);
      return (catId) => dosesByCat.get(catId) ?? [];
    },
  );
}
