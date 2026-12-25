import { and, asc, desc, eq, inArray, isNull } from "drizzle-orm";
import { chunkForBoundParameters } from "@/db/batch";
import { getDb } from "@/db/client";
import {
  type CleaningTarget,
  cleaningRecords,
  cleaningTargets,
} from "@/db/schema";
import { calculateNextDueAt, isCleaningOverdue } from "../domain/calculations";
import type { CleaningTargetWithStatus } from "../domain/cleaningTarget";

export async function listCleaningTargets(catId: string, d1?: D1Database) {
  const db = getDb(d1);
  return db
    .select()
    .from(cleaningTargets)
    .where(eq(cleaningTargets.catId, catId))
    .orderBy(asc(cleaningTargets.sortOrder));
}

/** 複数の猫の掃除対象を、一覧の並び順で読む（猫を参照できるかは呼び出し元で確かめる） */
export async function listCleaningTargetsByCatIds(
  catIds: readonly string[],
  d1?: D1Database,
): Promise<CleaningTarget[]> {
  const db = getDb(d1);
  const rows = await Promise.all(
    chunkForBoundParameters([...new Set(catIds)]).map((ids) =>
      db
        .select()
        .from(cleaningTargets)
        .where(inArray(cleaningTargets.catId, ids))
        .orderBy(asc(cleaningTargets.sortOrder)),
    ),
  );
  return rows.flat();
}

/**
 * 掃除対象を ID でまとめて読む。ID は、参照できることを確かめた記録・通知が持つものだけを渡すこと
 */
export async function listCleaningTargetsByIds(
  ids: readonly string[],
  d1?: D1Database,
): Promise<Map<string, CleaningTarget>> {
  const db = getDb(d1);
  const rows = await Promise.all(
    chunkForBoundParameters([...new Set(ids)]).map((chunk) =>
      db
        .select()
        .from(cleaningTargets)
        .where(inArray(cleaningTargets.id, chunk)),
    ),
  );
  return new Map(rows.flat().map((target) => [target.id, target]));
}

/** 猫の掃除対象を ID で 1 件読む。別の猫の掃除対象・見つからなければ null */
export async function getCleaningTargetForCat(
  catId: string,
  id: string,
  d1?: D1Database,
): Promise<CleaningTarget | null> {
  const [target] = await getDb(d1)
    .select()
    .from(cleaningTargets)
    .where(and(eq(cleaningTargets.id, id), eq(cleaningTargets.catId, catId)))
    .limit(1);
  return target ?? null;
}

export async function getCleaningTargetById(id: string) {
  const db = getDb();
  const [target] = await db
    .select()
    .from(cleaningTargets)
    .where(eq(cleaningTargets.id, id))
    .limit(1);
  return target ?? null;
}

/**
 * 猫の掃除対象一覧に、対象ごとの前回実施日・次回予定日・期限超過を付与して返す。
 * 個人利用規模の D1 を前提に、対象一覧と記録一覧を別々に取得して JS 側で結合する
 * （`src/features/timeline/infrastructure/queries.ts` と同じ方針）
 */
export async function listCleaningTargetsWithStatus(
  catId: string,
  now: Date,
  d1?: D1Database,
): Promise<CleaningTargetWithStatus[]> {
  const db = getDb(d1);
  const targets = await db
    .select()
    .from(cleaningTargets)
    .where(eq(cleaningTargets.catId, catId))
    .orderBy(asc(cleaningTargets.sortOrder));

  if (targets.length === 0) {
    return [];
  }

  const records = await db
    .select({
      cleaningTargetId: cleaningRecords.cleaningTargetId,
      performedAt: cleaningRecords.performedAt,
    })
    .from(cleaningRecords)
    .where(
      and(eq(cleaningRecords.catId, catId), isNull(cleaningRecords.deletedAt)),
    )
    .orderBy(desc(cleaningRecords.performedAt));

  const lastPerformedByTarget = new Map<string, Date>();
  for (const record of records) {
    if (!lastPerformedByTarget.has(record.cleaningTargetId)) {
      lastPerformedByTarget.set(record.cleaningTargetId, record.performedAt);
    }
  }

  return targets.map((target) => {
    const lastPerformedAt = lastPerformedByTarget.get(target.id) ?? null;
    const nextDueAt = calculateNextDueAt(
      lastPerformedAt,
      target.frequencyValue,
      target.frequencyUnit,
      target.notifyTime,
    );
    return {
      target,
      lastPerformedAt,
      nextDueAt,
      isOverdue: isCleaningOverdue(nextDueAt, now),
    };
  });
}
