import type { RecordActor } from "@/db/schema";
import { toWeightRecordContent } from "@/domain/entity/weightRecord";
import type { WeightRecordFormInput } from "@/domain/weight-records/schema";
import { createWeightRecordRepository } from "@/infrastructure/weight-records/weightRecordRepository";

/*
 * 記録の保存（ユースケース）。画面（GraphQL）と AI との接続（MCP）の両方から使う。
 * 猫を参照できるかは呼び出し側で確かめる
 */

/** 記録を追加し、その ID を返す。猫がメモリーへ移されていれば追加せず null */
export async function createWeightRecord(
  catId: string,
  data: WeightRecordFormInput,
  actor: RecordActor,
  d1: D1Database,
): Promise<string | null> {
  return createWeightRecordRepository(d1).add(
    catId,
    toWeightRecordContent(data),
    actor,
  );
}

/** 猫の記録を更新する。見つからない・猫がメモリーへ移されていれば false */
export async function updateWeightRecord(
  catId: string,
  id: string,
  data: WeightRecordFormInput,
  actor: RecordActor,
  d1: D1Database,
): Promise<boolean> {
  return createWeightRecordRepository(d1).update(
    catId,
    id,
    toWeightRecordContent(data),
    actor,
  );
}

/** 猫の記録を論理削除する（削除日時を入れ、一覧・タイムライン・集計から除く）。見つからない・猫がメモリーへ移されていれば false */
export async function deleteWeightRecord(
  catId: string,
  id: string,
  actor: RecordActor,
  d1: D1Database,
): Promise<boolean> {
  return createWeightRecordRepository(d1).remove(catId, id, actor);
}
