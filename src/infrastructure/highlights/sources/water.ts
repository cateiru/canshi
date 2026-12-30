import {
  belongsTo,
  catIdsTable,
  groupByOwner,
  type RecordPageColumns,
  recordsInRangeQuery,
} from "@/db/recordPages";
import { waterRecords as waterRecordsTable } from "@/db/schema";
import { WATER_RECORD_DAYS } from "@/domain/highlights/sources";
import {
  dayColumns,
  dayGroup,
  isKnownDay,
  monthlyAverages,
  recentMonthsRange,
} from "../monthlyAverages";
import {
  type HighlightSourceContext,
  highlightSource,
  recentDays,
} from "../source";

const COLUMNS: RecordPageColumns<typeof waterRecordsTable> = {
  owner: ({ catId }) => catId,
  at: ({ occurredAt }) => occurredAt,
};

/** きょうまでの、最近の水の記録。古い順 */
export function waterRecords(context: HighlightSourceContext) {
  return highlightSource(
    recordsInRangeQuery(
      context.db,
      waterRecordsTable,
      context.catIds,
      recentDays(WATER_RECORD_DAYS, context),
      [
        "occurredAt",
        "estimatedIntakeMl",
        "hasSpill",
        "wasWaterChanged",
        "subjectiveAmount",
      ],
      COLUMNS,
    ),
    (rows) => {
      const recordsByCat = groupByOwner(rows);
      return (catId) => recordsByCat.get(catId) ?? [];
    },
  );
}

/** きのうまでの 1 年の、月ごとの飲んだ量。残量のない記録がある日は、日ごと除く（`toDailyTotals` と同じ） */
export function waterMonths(context: HighlightSourceContext) {
  const { occurredAt, estimatedIntakeMl } = waterRecordsTable;
  const days = context.db
    .select(dayColumns(occurredAt, estimatedIntakeMl))
    .from(catIdsTable(context.catIds))
    .innerJoin(
      waterRecordsTable,
      belongsTo(waterRecordsTable, COLUMNS, recentMonthsRange(context)),
    )
    .groupBy(...dayGroup(occurredAt))
    .having(isKnownDay(estimatedIntakeMl))
    .as("days");
  return monthlyAverages(context, days);
}
