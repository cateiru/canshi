import { groupByOwner, recordsInRangeQuery } from "@/db/recordPages";
import { vomitRecords as vomitRecordsTable } from "@/db/schema";
import { type HighlightSourceContext, highlightSource } from "../source";

/** 嘔吐の記録。古い順 */
export function vomitRecords({ db, catIds, until }: HighlightSourceContext) {
  return highlightSource(
    // 「記録を始めた日」と「ふだんの間隔」を決めるのに、古い記録も要る（ふつうは月に数回で、長く使っても多くない）
    recordsInRangeQuery(
      db,
      vomitRecordsTable,
      catIds,
      { from: null, until },
      ["occurredAt", "hasBlood", "hasForeignObject"],
      { owner: ({ catId }) => catId, at: ({ occurredAt }) => occurredAt },
    ),
    (rows) => {
      const recordsByCat = groupByOwner(rows);
      return (catId) => recordsByCat.get(catId) ?? [];
    },
  );
}
