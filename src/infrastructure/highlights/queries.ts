import { inArray, sql } from "drizzle-orm";
import { getDb } from "@/db/client";
import {
  catIdsTable,
  groupByOwner,
  recordsInRangeQuery,
} from "@/db/recordPages";
import { notificationSettings, shampooRecords } from "@/db/schema";
import type { HighlightSources } from "@/domain/highlights";
import { resolveNotificationSettings } from "@/infrastructure/notifications/queries";

const MS_PER_DAY = 24 * 60 * 60 * 1000;

/**
 * 猫の ID → ハイライトを決めるのに使う記録と設定。指定した猫はすべて Map に入れて返す
 * （猫を参照できるかは呼び出し元で確かめる）。`now` は naive UTC（`getNaiveUtcNow`）で渡す。
 *
 * 記録の種類が増えても D1 への往復が増えないよう、すべての文を 1 回の `db.batch` で読む。カードを足すときは
 * 文を足し、必要な列と期間だけを読む。`db.batch` では、1 つの文で読む列の名前が重なると値がずれるため、
 * 名前の同じ列を 2 つのテーブルから読むときは別名を付ける
 */
export async function listHighlightSources(
  catIds: readonly string[],
  now: Date,
  d1: D1Database,
): Promise<Map<string, HighlightSources>> {
  const db = getDb(d1);
  // 先の日付で入力された記録は数えない
  const until = new Date(
    (Math.floor(now.getTime() / MS_PER_DAY) + 1) * MS_PER_DAY,
  );

  const [shampoos, settings] = await db.batch([
    // 前回が何年も前のこともあるため、始まりは絞らない（シャンプーの記録は、長く使っても多くない）
    recordsInRangeQuery(
      db,
      shampooRecords,
      catIds,
      { from: null, until },
      ["performedAt"],
      { owner: ({ catId }) => catId, at: ({ performedAt }) => performedAt },
    ),
    db
      .select()
      .from(notificationSettings)
      .where(
        inArray(
          notificationSettings.catId,
          sql`(SELECT cat_ids.value FROM ${catIdsTable(catIds)})`,
        ),
      ),
  ]);

  const shampoosByCat = groupByOwner(shampoos);
  const settingsByCat = Map.groupBy(settings, ({ catId }) => catId);
  return new Map(
    catIds.map((catId) => [
      catId,
      {
        shampooPerformedAts: (shampoosByCat.get(catId) ?? []).map(
          ({ performedAt }) => performedAt,
        ),
        notificationSettings: resolveNotificationSettings(
          settingsByCat.get(catId) ?? [],
          [],
        ),
      },
    ]),
  );
}
