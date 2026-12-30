import { groupByOwner, recordsInRangeQuery } from "@/db/recordPages";
import { symptoms as symptomsTable } from "@/db/schema";
import { symptomStatusChangesQuery } from "@/infrastructure/symptoms/queries";
import { getNaiveUtcNow } from "@/shared/datetime";
import { type HighlightSourceContext, highlightSource } from "../source";

/** 症状の記録。発症の古い順 */
export function symptoms({ db, catIds, until }: HighlightSourceContext) {
  return highlightSource(
    // 何年も続いている症状もあるため、始まりは絞らない（ふつうは月に数件もなく、長く使っても多くない）
    recordsInRangeQuery(
      db,
      symptomsTable,
      catIds,
      { from: null, until },
      ["id", "symptomType", "onsetAt", "status"],
      { owner: ({ catId }) => catId, at: ({ onsetAt }) => onsetAt },
    ),
    (rows) => {
      const recordsByCat = groupByOwner(rows);
      return (catId) => recordsByCat.get(catId) ?? [];
    },
  );
}

/** 症状の状態の変化。古い順 */
export function symptomStatusChanges({ db, catIds }: HighlightSourceContext) {
  return highlightSource(symptomStatusChangesQuery(db, catIds), (rows) => {
    const changesByCat = groupByOwner(
      rows.map(({ catId, symptomId, status, action, changedAt }) => ({
        ownerId: catId,
        record: {
          symptomId,
          status,
          isInitial: action === "create",
          // 保存した実際の日時を、発症日時と同じ naive UTC にそろえる
          changedAt: getNaiveUtcNow(changedAt),
        },
      })),
    );
    return (catId) => changesByCat.get(catId) ?? [];
  });
}
