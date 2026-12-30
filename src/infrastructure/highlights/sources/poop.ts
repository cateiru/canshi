import { groupByOwner, recordsInRangeQuery } from "@/db/recordPages";
import { poopRecords as poopRecordsTable } from "@/db/schema";
import { POOP_RECORD_DAYS } from "@/domain/highlights/sources";
import {
  type HighlightSourceContext,
  highlightSource,
  recentDays,
} from "../source";

/** きょうまでの、最近のうんちの記録。古い順 */
export function poopRecords(context: HighlightSourceContext) {
  return highlightSource(
    recordsInRangeQuery(
      context.db,
      poopRecordsTable,
      context.catIds,
      recentDays(POOP_RECORD_DAYS, context),
      [
        "occurredAt",
        "consistency",
        "amount",
        "color",
        "hasBlood",
        "hasForeignObject",
      ],
      { owner: ({ catId }) => catId, at: ({ occurredAt }) => occurredAt },
    ),
    (rows) => {
      const recordsByCat = groupByOwner(rows);
      return (catId) => recordsByCat.get(catId) ?? [];
    },
  );
}
