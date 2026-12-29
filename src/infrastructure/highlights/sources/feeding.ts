import { FEEDING_RECORD_DAYS } from "@/domain/highlights/sources";
import {
  feedingEstimatesQuery,
  groupFeedingEstimates,
} from "@/infrastructure/feeding-records/queries";
import { type HighlightSourceContext, highlightSource } from "../source";

const MS_PER_DAY = 24 * 60 * 60 * 1000;

/** きょうまでの、最近のごはんの記録。毎日増えるため、カードに要る日数だけを読む */
export function feedingRecords({ db, catIds, until }: HighlightSourceContext) {
  const from = new Date(until.getTime() - FEEDING_RECORD_DAYS * MS_PER_DAY);
  return highlightSource(
    feedingEstimatesQuery(db, catIds, { from, until }),
    (rows) => {
      const recordsByCat = groupFeedingEstimates(rows);
      return (catId) => recordsByCat.get(catId) ?? [];
    },
  );
}
