import { and, asc, count, eq, inArray, isNull } from "drizzle-orm";
import { chunkForBoundParameters } from "@/db/batch";
import { getDb } from "@/db/client";
import {
  householdMembers,
  type MemoLabel,
  memoLabels,
  memoRecordLabels,
  memoRecords,
} from "@/db/schema";
import type { MemoLabelView } from "../domain/memoLabel";

/** 家のメモのラベルの一覧。作った順（ユーザーが家に所属していることは呼び出し元で確認する） */
export async function listMemoLabels(
  householdId: string,
  d1: D1Database,
): Promise<MemoLabelView[]> {
  return getDb(d1)
    .select({
      id: memoLabels.id,
      name: memoLabels.name,
    })
    .from(memoLabels)
    .where(eq(memoLabels.householdId, householdId))
    .orderBy(asc(memoLabels.createdAt), asc(memoLabels.name));
}

/**
 * 家の ID → メモのラベルの一覧。作った順。ラベルのない家は含まない
 * （ユーザーが家に所属していることは呼び出し元で確認する）
 */
export async function listMemoLabelsByHouseholdIds(
  householdIds: readonly string[],
  d1: D1Database,
): Promise<Map<string, MemoLabel[]>> {
  const db = getDb(d1);
  const rows = await Promise.all(
    chunkForBoundParameters([...new Set(householdIds)]).map((ids) =>
      db
        .select()
        .from(memoLabels)
        .where(inArray(memoLabels.householdId, ids))
        .orderBy(asc(memoLabels.createdAt), asc(memoLabels.name)),
    ),
  );
  return Map.groupBy(rows.flat(), ({ householdId }) => householdId);
}

/** ラベルの ID → ラベルを管理する家の ID */
export async function getHouseholdIdsByMemoLabelIds(
  labelIds: readonly string[],
  d1: D1Database,
): Promise<Map<string, string>> {
  const db = getDb(d1);
  const rows = await Promise.all(
    chunkForBoundParameters([...new Set(labelIds)]).map((ids) =>
      db
        .select({ id: memoLabels.id, householdId: memoLabels.householdId })
        .from(memoLabels)
        .where(inArray(memoLabels.id, ids)),
    ),
  );
  return new Map(rows.flat().map(({ id, householdId }) => [id, householdId]));
}

/** ラベルの ID → 付いているメモ（削除したものを除く）の数。付いていないラベルは含まない */
export async function countMemoRecordsByLabelIds(
  labelIds: readonly string[],
  d1: D1Database,
): Promise<Map<string, number>> {
  const db = getDb(d1);
  const rows = await Promise.all(
    chunkForBoundParameters([...new Set(labelIds)]).map((ids) =>
      db
        .select({ labelId: memoRecordLabels.memoLabelId, count: count() })
        .from(memoRecordLabels)
        .innerJoin(
          memoRecords,
          and(
            eq(memoRecords.id, memoRecordLabels.memoRecordId),
            isNull(memoRecords.deletedAt),
          ),
        )
        .where(inArray(memoRecordLabels.memoLabelId, ids))
        .groupBy(memoRecordLabels.memoLabelId),
    ),
  );
  return new Map(rows.flat().map(({ labelId, count }) => [labelId, count]));
}

/** メモのラベルと、付いているメモ（削除したものを除く）の数 */
export type MemoLabelWithCount = MemoLabel & { memoCount: number };

/**
 * 複数の家のメモのラベルの一覧に、付いているメモの数を添えて返す。作った順
 * （ユーザーが家に所属していることは呼び出し元で確認する）
 */
export async function listMemoLabelsWithCount(
  householdIds: string[],
  d1: D1Database,
): Promise<MemoLabelWithCount[]> {
  const db = getDb(d1);
  const rows: MemoLabelWithCount[] = [];
  // 家の ID は D1 のバインド上限に収まるよう分割する
  for (const ids of chunkForBoundParameters(householdIds)) {
    const labels = await db
      .select({ label: memoLabels, memoCount: count(memoRecords.id) })
      .from(memoLabels)
      .leftJoin(
        memoRecordLabels,
        eq(memoRecordLabels.memoLabelId, memoLabels.id),
      )
      .leftJoin(
        memoRecords,
        and(
          eq(memoRecords.id, memoRecordLabels.memoRecordId),
          isNull(memoRecords.deletedAt),
        ),
      )
      .where(inArray(memoLabels.householdId, ids))
      .groupBy(memoLabels.id)
      .orderBy(asc(memoLabels.createdAt), asc(memoLabels.name));
    rows.push(
      ...labels.map(({ label, memoCount }) => ({ ...label, memoCount })),
    );
  }
  return rows;
}

/** ユーザーが所属する家のラベル。存在しない・別の家のラベルなら null */
export async function getMemoLabelForUser(
  userId: string,
  id: string,
  d1: D1Database,
): Promise<MemoLabel | null> {
  const [row] = await getDb(d1)
    .select({ label: memoLabels })
    .from(memoLabels)
    .innerJoin(
      householdMembers,
      eq(memoLabels.householdId, householdMembers.householdId),
    )
    .where(and(eq(memoLabels.id, id), eq(householdMembers.userId, userId)))
    .limit(1);
  return row?.label ?? null;
}

/** ユーザーが所属する家の、名前が一致するラベル。なければ null */
export async function getMemoLabelByNameForUser(
  userId: string,
  householdId: string,
  name: string,
  d1: D1Database,
): Promise<MemoLabel | null> {
  const [row] = await getDb(d1)
    .select({ label: memoLabels })
    .from(memoLabels)
    .innerJoin(
      householdMembers,
      eq(memoLabels.householdId, householdMembers.householdId),
    )
    .where(
      and(
        eq(memoLabels.householdId, householdId),
        eq(memoLabels.name, name),
        eq(householdMembers.userId, userId),
      ),
    )
    .limit(1);
  return row?.label ?? null;
}

/** 猫のメモ（削除したものを除く）に付いているラベルの一覧。作った順 */
export async function listMemoLabelsUsedByCat(
  catId: string,
  d1: D1Database,
): Promise<MemoLabelView[]> {
  return (await listMemoLabelsUsedByCats([catId], d1)).get(catId) ?? [];
}

/** 猫の ID → メモに付いているラベルの一覧（`listMemoLabelsUsedByCat`）。ラベルのない猫は含まない */
export async function listMemoLabelsUsedByCats(
  catIds: readonly string[],
  d1: D1Database,
): Promise<Map<string, MemoLabelView[]>> {
  const db = getDb(d1);
  const rows = await Promise.all(
    chunkForBoundParameters([...new Set(catIds)]).map((ids) =>
      db
        .selectDistinct({
          catId: memoRecords.catId,
          id: memoLabels.id,
          name: memoLabels.name,
          // SELECT DISTINCT の並び順に使うため、列に含める
          createdAt: memoLabels.createdAt,
        })
        .from(memoLabels)
        .innerJoin(
          memoRecordLabels,
          eq(memoRecordLabels.memoLabelId, memoLabels.id),
        )
        .innerJoin(
          memoRecords,
          eq(memoRecords.id, memoRecordLabels.memoRecordId),
        )
        .where(
          and(inArray(memoRecords.catId, ids), isNull(memoRecords.deletedAt)),
        )
        .orderBy(asc(memoLabels.createdAt), asc(memoLabels.name)),
    ),
  );
  const labelsByCatId = new Map<string, MemoLabelView[]>();
  for (const { catId, createdAt: _createdAt, ...label } of rows.flat()) {
    const labels = labelsByCatId.get(catId) ?? [];
    labels.push(label);
    labelsByCatId.set(catId, labels);
  }
  return labelsByCatId;
}

/**
 * 複数のメモに付いているラベルを、メモの ID ごとに返す。ラベルのないメモは含めない
 * （メモを読めることは呼び出し元で確認する）
 */
export async function listMemoLabelsByRecordIds(
  memoRecordIds: string[],
  d1: D1Database,
): Promise<Map<string, MemoLabelView[]>> {
  const db = getDb(d1);
  const labelsByRecordId = new Map<string, MemoLabelView[]>();
  for (const ids of chunkForBoundParameters(memoRecordIds)) {
    const rows = await db
      .select({
        memoRecordId: memoRecordLabels.memoRecordId,
        id: memoLabels.id,
        name: memoLabels.name,
      })
      .from(memoRecordLabels)
      .innerJoin(memoLabels, eq(memoLabels.id, memoRecordLabels.memoLabelId))
      .where(inArray(memoRecordLabels.memoRecordId, ids))
      .orderBy(asc(memoLabels.createdAt), asc(memoLabels.name));
    for (const { memoRecordId, ...label } of rows) {
      const list = labelsByRecordId.get(memoRecordId) ?? [];
      list.push(label);
      labelsByRecordId.set(memoRecordId, list);
    }
  }
  return labelsByRecordId;
}
