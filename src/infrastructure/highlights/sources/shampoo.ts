import { groupByOwner, recordsInRangeQuery } from "@/db/recordPages";
import { shampooRecords } from "@/db/schema";
import { type HighlightSourceContext, highlightSource } from "../source";

/** シャンプーした日時。古い順 */
export function shampooPerformedAts({
  db,
  catIds,
  until,
}: HighlightSourceContext) {
  return highlightSource(
    // 前回が何年も前のこともあるため、始まりは絞らない（シャンプーの記録は、長く使っても多くない）
    recordsInRangeQuery(
      db,
      shampooRecords,
      catIds,
      { from: null, until },
      ["performedAt"],
      { owner: ({ catId }) => catId, at: ({ performedAt }) => performedAt },
    ),
    (rows) => {
      const recordsByCat = groupByOwner(rows);
      return (catId) =>
        (recordsByCat.get(catId) ?? []).map(({ performedAt }) => performedAt);
    },
  );
}
