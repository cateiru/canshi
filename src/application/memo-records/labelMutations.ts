import { toMemoLabelContent } from "@/domain/entity/memoLabel";
import type { MemoLabelFormInput } from "@/domain/memo-records/labelSchema";
import {
  getMemoLabelByNameForUser,
  getMemoLabelForUser,
} from "@/infrastructure/memo-records/labelQueries";
import { createMemoLabelRepository } from "@/infrastructure/memo-records/memoLabelRepository";

/*
 * メモのラベルの保存・削除（ユースケース）。画面（`src/presentation/memo-records/labelGraphql.ts`）と外部接続（AI との接続・API）の
 * 両方から使う。家のメンバーであることはリポジトリの文の中で確かめる
 */

/** 保存できなかった理由。`notFound` は、家・ラベルが見つからない（家のメンバーでない場合を含む） */
export type SaveMemoLabelFailure = "notFound" | "duplicateName";

export type SaveMemoLabelResult =
  { id: string } | { failure: SaveMemoLabelFailure };

/** 家にラベルを追加する。登録後に家は変えられない */
export async function createMemoLabel(
  userId: string,
  householdId: string,
  data: MemoLabelFormInput,
  d1: D1Database,
): Promise<SaveMemoLabelResult> {
  const content = toMemoLabelContent(data);
  const id = await createMemoLabelRepository(d1).addForMember(
    userId,
    householdId,
    content,
  );
  if (id != null) {
    return { id };
  }
  const sameName = await getMemoLabelByNameForUser(
    userId,
    householdId,
    content.name,
    d1,
  );
  return { failure: sameName ? "duplicateName" : "notFound" };
}

/**
 * ユーザーが所属する家のラベルを更新する。別の家のラベルは、存在しないラベルと区別せずに扱う
 */
export async function updateMemoLabel(
  userId: string,
  id: string,
  data: MemoLabelFormInput,
  d1: D1Database,
): Promise<SaveMemoLabelResult> {
  const updated = await createMemoLabelRepository(d1).updateForMember(
    userId,
    id,
    toMemoLabelContent(data),
  );
  if (updated) {
    return { id };
  }
  const label = await getMemoLabelForUser(userId, id, d1);
  return { failure: label ? "duplicateName" : "notFound" };
}

/**
 * ユーザーが所属する家のラベルを削除する。メモに付いているラベルは削除できない（`inUse`）。
 * 別の家のラベルは、存在しないラベルと区別せずに扱う
 */
export async function deleteMemoLabel(
  userId: string,
  id: string,
  d1: D1Database,
): Promise<"deleted" | "notFound" | "inUse"> {
  if (await createMemoLabelRepository(d1).removeUnusedForMember(userId, id)) {
    return "deleted";
  }
  const label = await getMemoLabelForUser(userId, id, d1);
  return label ? "inUse" : "notFound";
}
