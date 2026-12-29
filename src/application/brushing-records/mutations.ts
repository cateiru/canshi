import type { RecordActor } from "@/db/schema";
import type { BrushingRecordFormInput } from "@/domain/brushing-records/schema";
import { toBrushingRecordContent } from "@/domain/entity/brushingRecord";
import { createBrushingRecordRepository } from "@/infrastructure/brushing-records/brushingRecordRepository";

/*
 * 記録の保存（ユースケース）。画面（GraphQL）と AI との接続（MCP）の両方から使う。
 * 猫を参照できるかは呼び出し側で確かめる
 */

/** 記録を追加し、その ID を返す。猫がメモリーへ移されていれば追加せず null */
export async function createBrushingRecord(
  catId: string,
  data: BrushingRecordFormInput,
  actor: RecordActor,
  d1: D1Database,
): Promise<string | null> {
  return createBrushingRecordRepository(d1).add(
    catId,
    toBrushingRecordContent(data),
    actor,
  );
}

/** 猫の記録を更新する。見つからない・猫がメモリーへ移されていれば false */
export async function updateBrushingRecord(
  catId: string,
  id: string,
  data: BrushingRecordFormInput,
  actor: RecordActor,
  d1: D1Database,
): Promise<boolean> {
  return createBrushingRecordRepository(d1).update(
    catId,
    id,
    toBrushingRecordContent(data),
    actor,
  );
}

/** 猫の記録を論理削除する（削除日時を入れ、一覧・タイムライン・集計から除く）。見つからない・猫がメモリーへ移されていれば false */
export async function deleteBrushingRecord(
  catId: string,
  id: string,
  actor: RecordActor,
  d1: D1Database,
): Promise<boolean> {
  return createBrushingRecordRepository(d1).remove(catId, id, actor);
}
