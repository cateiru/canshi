import { and, asc, desc, eq, isNull, sql } from "drizzle-orm";
import { catIdsTable, groupByOwner } from "@/db/recordPages";
import {
  cleaningRecords as recordsTable,
  cleaningTargets as targetsTable,
} from "@/db/schema";
import { getNaiveUtcNow } from "@/shared/datetime";
import { type HighlightSourceContext, highlightSource } from "../source";

/** 有効な掃除対象と、前回の実施日時 */
export function cleaningTargets({ db, catIds }: HighlightSourceContext) {
  const { performedAt } = recordsTable;
  // 掃除の画面と同じく、先の日付の記録も数える。集計すると毎日の掃除では読む行が増え続けるため、1 件だけを読む
  const latest = db
    .select({ performedAt })
    .from(recordsTable)
    .where(
      and(
        eq(recordsTable.cleaningTargetId, targetsTable.id),
        isNull(recordsTable.deletedAt),
      ),
    )
    .orderBy(desc(performedAt))
    .limit(1);
  return highlightSource(
    db
      .select({
        ownerId: sql<string>`cat_ids.value`,
        record: {
          id: targetsTable.id,
          name: targetsTable.name,
          frequencyValue: targetsTable.frequencyValue,
          frequencyUnit: targetsTable.frequencyUnit,
          createdAt: targetsTable.createdAt,
          lastPerformedAt: sql<Date | null>`(${latest})`
            .mapWith(performedAt)
            .as("last_performed_at"),
        },
      })
      .from(catIdsTable(catIds))
      .innerJoin(
        targetsTable,
        and(
          sql`${targetsTable.catId} = cat_ids.value`,
          eq(targetsTable.isActive, true),
        ),
      )
      .orderBy(asc(targetsTable.sortOrder), asc(targetsTable.id)),
    (rows) => {
      const targetsByCat = groupByOwner(
        rows.map(({ ownerId, record }) => ({
          ownerId,
          // 対象を追加した実際の日時を、記録の日時と同じ naive UTC にそろえる
          record: { ...record, createdAt: getNaiveUtcNow(record.createdAt) },
        })),
      );
      return (catId) => targetsByCat.get(catId) ?? [];
    },
  );
}
