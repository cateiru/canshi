import { and, eq, gt, sql } from "drizzle-orm";
import type { BatchItem } from "drizzle-orm/batch";
import { getDb } from "@/db/client";
import { insertWhere } from "@/db/conditionalInsert";
import { catIdsTable } from "@/db/recordPages";
import {
  type CatHighlightCache,
  catHighlightCaches,
  catRevisions,
  cats,
} from "@/db/schema";
import type { ShownHighlight } from "@/domain/highlights/highlight";

/*
 * 求めたハイライトを残しておき、猫・記録・日付が変わるまで使う。使えるかの決まりは
 * `docs/context/highlights.md` の「キャッシュ」にある
 */

/** Worker の版の情報。開発サーバー・テストのように、ない環境ではキャッシュを使わない */
export type HighlightCacheEnv = Partial<Pick<Env, "CF_VERSION_METADATA">>;

/** 今の猫の番号。まだ何も変えていない猫には行がない */
export const currentRevision = sql<number>`coalesce(${catRevisions.revision}, 0)`;

/** 猫の ID → 残しておいたハイライト。まだ使えるものだけを返す。`now` は naive UTC で渡す */
export async function listHighlightCaches(
  catIds: readonly string[],
  { appVersion, now }: { appVersion: string; now: Date },
  d1: D1Database,
): Promise<Map<string, ShownHighlight[]>> {
  const rows = await getDb(d1)
    .select({
      catId: catHighlightCaches.catId,
      highlights: catHighlightCaches.highlights,
    })
    .from(catIdsTable(catIds))
    .innerJoin(
      catHighlightCaches,
      sql`${catHighlightCaches.catId} = cat_ids.value`,
    )
    .leftJoin(catRevisions, eq(catRevisions.catId, catHighlightCaches.catId))
    .where(
      and(
        eq(catHighlightCaches.revision, currentRevision),
        eq(catHighlightCaches.appVersion, appVersion),
        gt(catHighlightCaches.expiresAt, now),
      ),
    );
  return new Map(
    rows.map(({ catId, highlights }) => [
      catId,
      highlights as ShownHighlight[],
    ]),
  );
}

/**
 * 求めたハイライトを残す。もとの記録を読んだ後に猫・記録が変わっていれば（`revision` が進んでいれば）、もう使えないため
 * 残さない。猫が削除されていたときも同じ
 */
export async function saveHighlightCaches(
  caches: readonly (Omit<CatHighlightCache, "highlights"> & {
    highlights: readonly ShownHighlight[];
  })[],
  d1: D1Database,
): Promise<void> {
  const db = getDb(d1);
  const { revision, appVersion, expiresAt, highlights } = catHighlightCaches;
  const statements = caches.map((cache) =>
    insertWhere(
      db,
      catHighlightCaches,
      cache,
      sql`EXISTS (
        SELECT 1 FROM ${cats}
        LEFT JOIN ${catRevisions} ON ${catRevisions.catId} = ${cats.id}
        WHERE ${cats.id} = ${cache.catId} AND ${currentRevision} = ${cache.revision}
      )`,
    ).onConflictDoUpdate({
      target: catHighlightCaches.catId,
      set: Object.fromEntries(
        Object.entries({ revision, appVersion, expiresAt, highlights }).map(
          ([key, column]) => [
            key,
            sql`excluded.${sql.identifier(column.name)}`,
          ],
        ),
      ),
    }),
  );
  await db.batch(
    statements as unknown as [BatchItem<"sqlite">, ...BatchItem<"sqlite">[]],
  );
}
