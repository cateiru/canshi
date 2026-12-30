import { groupByOwner, recordsInRangeQuery } from "@/db/recordPages";
import { brushingRecords as brushingRecordsTable } from "@/db/schema";
import { recentMonths } from "@/domain/highlights/calculations";
import { HIGHLIGHT_MONTHS } from "@/domain/highlights/sources";
import {
  getNaiveLocalDateParts,
  localDateToUtcMidnight,
} from "@/domain/notifications/rules/localDate";
import { type HighlightSourceContext, highlightSource } from "../source";

/** きょうの月までの 1 年の、ブラッシングの記録。古い順 */
export function brushingRecords({
  db,
  catIds,
  now,
  until,
}: HighlightSourceContext) {
  const [firstMonth] = recentMonths(
    getNaiveLocalDateParts(now),
    HIGHLIGHT_MONTHS,
  );
  return highlightSource(
    // 毎日しても 1 年で 365 件ほどなので、日や月ごとに集計せずに読み、どのカードでも使う
    recordsInRangeQuery(
      db,
      brushingRecordsTable,
      catIds,
      { from: localDateToUtcMidnight(firstMonth), until },
      [
        "performedAt",
        "shedAmount",
        "durationMinutes",
        "hasMats",
        "hasSkinIssue",
      ],
      { owner: ({ catId }) => catId, at: ({ performedAt }) => performedAt },
    ),
    (rows) => {
      const recordsByCat = groupByOwner(rows);
      return (catId) => recordsByCat.get(catId) ?? [];
    },
  );
}
