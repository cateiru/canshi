import { and, asc, desc, eq, isNull, sql } from "drizzle-orm";
import { withinDateRange } from "@/db/dateRange";
import { catIdsTable, groupByOwner } from "@/db/recordPages";
import {
  cleaningRecords as recordsTable,
  cleaningTargets as targetsTable,
} from "@/db/schema";
import { CLEANING_RECORD_DAYS } from "@/domain/highlights/sources";
import { getNaiveUtcNow } from "@/shared/datetime";
import {
  type HighlightSourceContext,
  highlightSource,
  recentDays,
} from "../source";

/**
 * `CLEANING_RECORD_DAYS` 日より前の記録を、掃除対象ごとに読む件数。ふだんの間隔には、記録のある日が 6 日分あれば
 * 足りる。同じ日に何度か記録していても足りるよう、多めに読む
 */
const EARLIER_RECORDS = 20;

/**
 * 有効な掃除対象と、その実施日時。毎日の掃除もあるため、期間を絞って読む。数か月ごとの掃除は、期間だけで絞ると
 * 間隔を求められないため、それより前の記録も、新しいほうから決まった件数だけ読む
 */
export function cleaningTargets(context: HighlightSourceContext) {
  const { db, catIds } = context;
  const { performedAt } = recordsTable;
  const { from, until } = recentDays(CLEANING_RECORD_DAYS, context);
  const performedAtOfTarget = (until: Date | null) =>
    db
      .select({ performedAt })
      .from(recordsTable)
      .where(
        and(
          eq(recordsTable.cleaningTargetId, targetsTable.id),
          isNull(recordsTable.deletedAt),
          withinDateRange(performedAt, { from: null, until }),
        ),
      )
      .orderBy(desc(performedAt))
      .limit(1);
  // 掃除の画面と同じく、先の日付の記録も数える
  const latest = performedAtOfTarget(null);
  const earliest = performedAtOfTarget(from).offset(EARLIER_RECORDS - 1);
  return highlightSource(
    db
      .select({
        ownerId: sql<string>`cat_ids.value`,
        target: {
          id: targetsTable.id,
          name: targetsTable.name,
          frequencyValue: targetsTable.frequencyValue,
          frequencyUnit: targetsTable.frequencyUnit,
          createdAt: targetsTable.createdAt,
          lastPerformedAt: sql<Date | null>`(${latest})`
            .mapWith(performedAt)
            .as("last_performed_at"),
        },
        performedAt,
      })
      .from(catIdsTable(catIds))
      .innerJoin(
        targetsTable,
        and(
          sql`${targetsTable.catId} = cat_ids.value`,
          eq(targetsTable.isActive, true),
        ),
      )
      .leftJoin(
        recordsTable,
        and(
          eq(recordsTable.cleaningTargetId, targetsTable.id),
          isNull(recordsTable.deletedAt),
          // それより前の記録が `EARLIER_RECORDS` 件に満たなければ、はじめから読む
          sql`${performedAt} >= COALESCE((${earliest}), 0)`,
          withinDateRange(performedAt, { from: null, until }),
        ),
      )
      .orderBy(
        asc(targetsTable.sortOrder),
        asc(targetsTable.id),
        asc(performedAt),
      ),
    (rows) => {
      const rowsByTarget = Map.groupBy(rows, ({ target }) => target.id);
      const targetsByCat = groupByOwner(
        [...rowsByTarget.values()].map((ofTarget) => {
          const [{ ownerId, target }] = ofTarget;
          return {
            ownerId,
            record: {
              ...target,
              // 対象を追加した実際の日時を、記録の日時と同じ naive UTC にそろえる
              createdAt: getNaiveUtcNow(target.createdAt),
              performedAts: ofTarget.flatMap(
                ({ performedAt }) => performedAt ?? [],
              ),
            },
          };
        }),
      );
      return (catId) => targetsByCat.get(catId) ?? [];
    },
  );
}
