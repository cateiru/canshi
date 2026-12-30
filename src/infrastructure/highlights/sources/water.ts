import { groupByOwner, recordsInRangeQuery } from "@/db/recordPages";
import { waterRecords as waterRecordsTable } from "@/db/schema";
import { WATER_RECORD_DAYS } from "@/domain/highlights/sources";
import {
  type HighlightSourceContext,
  highlightSource,
  recentDays,
} from "../source";

/** きょうまでの、最近の水の記録。古い順 */
export function waterRecords(context: HighlightSourceContext) {
  return highlightSource(
    recordsInRangeQuery(
      context.db,
      waterRecordsTable,
      context.catIds,
      recentDays(WATER_RECORD_DAYS, context),
      ["occurredAt", "estimatedIntakeMl", "hasSpill"],
      { owner: ({ catId }) => catId, at: ({ occurredAt }) => occurredAt },
    ),
    (rows) => {
      const recordsByCat = groupByOwner(rows);
      return (catId) => recordsByCat.get(catId) ?? [];
    },
  );
}
