import type { RecordActor } from "@/db/schema";
import type { ShampooRecordContent } from "@/domain/entity/shampooRecord";

/**
 * シャンプーの記録の保存先。どの操作も猫（`catId`）で絞り、別の猫の記録には触れない。
 * 実装は `src/features/shampoo-records/infrastructure/shampooRecordRepository.ts`
 */
export interface ShampooRecordRepository {
  /** 記録を追加し、その ID を返す。猫がメモリーへ移されていれば追加せず null */
  add(
    catId: string,
    content: ShampooRecordContent,
    actor: RecordActor,
  ): Promise<string | null>;
  /** 記録を書き換える。見つからない・猫がメモリーへ移されていれば false */
  update(
    catId: string,
    id: string,
    content: ShampooRecordContent,
    actor: RecordActor,
  ): Promise<boolean>;
  /** 記録を論理削除する（削除日時を入れる）。見つからない・削除済み・猫がメモリーへ移されていれば false */
  remove(catId: string, id: string, actor: RecordActor): Promise<boolean>;
}
