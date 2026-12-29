import type { RecordActor } from "@/db/schema";
import type { WaterRecordContent } from "@/domain/entity/waterRecord";

/**
 * 飲水の記録の保存先。どの操作も猫（`catId`）で絞り、別の猫の記録には触れない。
 * 実装は `src/features/water-records/infrastructure/waterRecordRepository.ts`
 */
export interface WaterRecordRepository {
  /** 記録を追加し、その ID を返す。猫がメモリーへ移されていれば追加せず null */
  add(
    catId: string,
    content: WaterRecordContent,
    actor: RecordActor,
  ): Promise<string | null>;
  /** 記録を書き換える。見つからない・猫がメモリーへ移されていれば false */
  update(
    catId: string,
    id: string,
    content: WaterRecordContent,
    actor: RecordActor,
  ): Promise<boolean>;
  /** 記録を論理削除する（削除日時を入れる）。見つからない・削除済み・猫がメモリーへ移されていれば false */
  remove(catId: string, id: string, actor: RecordActor): Promise<boolean>;
}
