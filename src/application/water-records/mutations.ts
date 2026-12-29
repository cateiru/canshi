import type { RecordActor } from "@/db/schema";
import { toWaterRecordContent } from "@/domain/entity/waterRecord";
import type { WaterRecordFormInput } from "@/domain/water-records/schema";
import { createWaterRecordRepository } from "@/infrastructure/water-records/waterRecordRepository";

/*
 * 記録の保存（ユースケース）。画面（GraphQL）と AI との接続（MCP）の
 * 両方から使う。猫を参照できるかは呼び出し側で確かめる
 */

/** 記録を追加し、その ID を返す。猫がメモリーへ移されていれば追加せず null */
export async function createWaterRecord(
  catId: string,
  data: WaterRecordFormInput,
  actor: RecordActor,
  d1: D1Database,
): Promise<string | null> {
  return createWaterRecordRepository(d1).add(
    catId,
    toWaterRecordContent(data),
    actor,
  );
}

/** 猫の記録を更新する。見つからない・猫がメモリーへ移されていれば false */
export async function updateWaterRecord(
  catId: string,
  id: string,
  data: WaterRecordFormInput,
  actor: RecordActor,
  d1: D1Database,
): Promise<boolean> {
  return createWaterRecordRepository(d1).update(
    catId,
    id,
    toWaterRecordContent(data),
    actor,
  );
}

/** 猫の記録を論理削除する（削除日時を入れ、一覧・タイムライン・集計から除く）。見つからない・猫がメモリーへ移されていれば false */
export async function deleteWaterRecord(
  catId: string,
  id: string,
  actor: RecordActor,
  d1: D1Database,
): Promise<boolean> {
  return createWaterRecordRepository(d1).remove(catId, id, actor);
}
