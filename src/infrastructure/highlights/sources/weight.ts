import { groupByOwner, recordsInRangeQuery } from "@/db/recordPages";
import { weightRecords as weightRecordsTable } from "@/db/schema";
import { type HighlightSourceContext, highlightSource } from "../source";

/** 体重の記録。古い順 */
export function weightRecords({ db, catIds, until }: HighlightSourceContext) {
  return highlightSource(
    // 「これまででいちばん重い」や「前回のBCS」を決めるのに、すべての記録が要る（ふつうは月に数回で、長く使っても多くない）
    recordsInRangeQuery(
      db,
      weightRecordsTable,
      catIds,
      { from: null, until },
      ["occurredAt", "catWeightKg", "bcs"],
      { owner: ({ catId }) => catId, at: ({ occurredAt }) => occurredAt },
    ),
    (rows) => {
      const recordsByCat = groupByOwner(rows);
      return (catId) => recordsByCat.get(catId) ?? [];
    },
  );
}
