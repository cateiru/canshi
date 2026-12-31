import {
  and,
  asc,
  desc,
  eq,
  exists,
  isNull,
  lte,
  ne,
  or,
  sql,
} from "drizzle-orm";
import { belongsTo, catIdsTable, groupByOwner } from "@/db/recordPages";
import {
  feedingRecordItems,
  feedingRecords,
  vomitRecords as vomitRecordsTable,
} from "@/db/schema";
import { type HighlightSourceContext, highlightSource } from "../source";

/** 嘔吐の記録と、その前に最後に食べたごはんの日時。古い順 */
export function vomitRecords({ db, catIds, until }: HighlightSourceContext) {
  const { occurredAt, hasBlood, hasForeignObject } = vomitRecordsTable;
  // 量のわからないものは、食べたとみなす（`isEaten` と同じ）
  const isEaten = exists(
    db
      .select({ found: sql`1` })
      .from(feedingRecordItems)
      .where(
        and(
          eq(feedingRecordItems.feedingRecordId, feedingRecords.id),
          or(
            isNull(feedingRecordItems.estimatedIntakeG),
            ne(feedingRecordItems.estimatedIntakeG, 0),
          ),
        ),
      ),
  );
  // 猫と日時のインデックスを新しいほうからたどり、1 件で止まる
  const lastFedAt = db
    .select({ occurredAt: feedingRecords.occurredAt })
    .from(feedingRecords)
    .where(
      and(
        sql`${feedingRecords.catId} = cat_ids.value`,
        isNull(feedingRecords.deletedAt),
        lte(feedingRecords.occurredAt, occurredAt),
        isEaten,
      ),
    )
    .orderBy(desc(feedingRecords.occurredAt))
    .limit(1);
  return highlightSource(
    // 「記録を始めた日」と「ふだんの間隔」を決めるのに、古い記録も要る（ふつうは月に数回で、長く使っても多くない）
    db
      .select({
        ownerId: sql<string>`cat_ids.value`,
        record: {
          occurredAt,
          hasBlood,
          hasForeignObject,
          lastFedAt: sql<Date | null>`${lastFedAt}`
            .mapWith(feedingRecords.occurredAt)
            .as("last_fed_at"),
        },
      })
      .from(catIdsTable(catIds))
      .innerJoin(
        vomitRecordsTable,
        belongsTo(
          vomitRecordsTable,
          {
            owner: ({ catId }) => catId,
            at: ({ occurredAt }) => occurredAt,
          },
          { from: null, until },
        ),
      )
      .orderBy(asc(occurredAt), asc(vomitRecordsTable.id)),
    (rows) => {
      const recordsByCat = groupByOwner(rows);
      return (catId) => recordsByCat.get(catId) ?? [];
    },
  );
}
