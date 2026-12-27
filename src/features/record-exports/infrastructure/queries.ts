import { and, eq, inArray, lte, sql } from "drizzle-orm";
import { chunkForBoundParameters } from "@/db/batch";
import { getDb } from "@/db/client";
import { recordExports, users } from "@/db/schema";

/** 出力の一覧に出す件数の上限。古いものは表示しない（削除はしない） */
export const RECORD_EXPORT_LIST_LIMIT = 50;

/** 出力を、依頼したユーザーの名前を添えて読む文 */
function selectRecordExportListItems(db: ReturnType<typeof getDb>) {
  return db
    .select({
      id: recordExports.id,
      householdId: recordExports.householdId,
      recordTypes: recordExports.recordTypes,
      includeMedia: recordExports.includeMedia,
      status: recordExports.status,
      failureReason: recordExports.failureReason,
      sizeBytes: recordExports.sizeBytes,
      createdAt: recordExports.createdAt,
      finishedAt: recordExports.finishedAt,
      requestedByName: users.name,
    })
    .from(recordExports)
    .innerJoin(users, eq(users.id, recordExports.requestedByUserId));
}

export type RecordExportListItem = Awaited<
  ReturnType<typeof selectRecordExportListItems>
>[number];

/**
 * 家の ID → その家の記録の出力（新しい順に、家ごとに `RECORD_EXPORT_LIST_LIMIT` 件まで）。
 * 家を参照できるかは、呼び出し側で確かめる
 */
export async function listRecordExportsByHouseholds(
  householdIds: readonly string[],
  d1?: D1Database,
): Promise<Map<string, RecordExportListItem[]>> {
  const db = getDb(d1);
  // created_at は秒単位のため、同じ秒に作られたものは rowid（作った順）で並べる
  const newest = sql`${recordExports.createdAt} DESC, ${recordExports}.rowid DESC`;
  const rows: RecordExportListItem[] = [];
  // 件数の上限の比較値の分を 1 個予約する
  for (const ids of chunkForBoundParameters([...new Set(householdIds)], 1)) {
    const ranked = db
      .select({
        id: recordExports.id,
        rank: sql<number>`row_number() OVER (PARTITION BY ${recordExports.householdId} ORDER BY ${newest})`.as(
          "rank",
        ),
      })
      .from(recordExports)
      .where(inArray(recordExports.householdId, ids))
      .as("ranked");
    rows.push(
      ...(await selectRecordExportListItems(db)
        .innerJoin(ranked, eq(ranked.id, recordExports.id))
        .where(lte(ranked.rank, RECORD_EXPORT_LIST_LIMIT))
        .orderBy(newest)),
    );
  }
  return Map.groupBy(rows, ({ householdId }) => householdId);
}

/** 家の出力を 1 件、一覧と同じ形で返す。別の家の出力なら null */
export async function getRecordExportListItem(
  householdId: string,
  recordExportId: string,
  d1?: D1Database,
): Promise<RecordExportListItem | null> {
  const [row] = await selectRecordExportListItems(getDb(d1))
    .where(
      and(
        eq(recordExports.id, recordExportId),
        eq(recordExports.householdId, householdId),
      ),
    )
    .limit(1);
  return row ?? null;
}

/** 家の出力を 1 件返す。別の家の出力なら null */
export async function getRecordExport(
  householdId: string,
  recordExportId: string,
  d1?: D1Database,
) {
  const db = getDb(d1);
  const [row] = await db
    .select()
    .from(recordExports)
    .where(
      and(
        eq(recordExports.id, recordExportId),
        eq(recordExports.householdId, householdId),
      ),
    )
    .limit(1);
  return row ?? null;
}
