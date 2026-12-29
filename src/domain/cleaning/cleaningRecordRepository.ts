import type { RecordActor } from "@/db/schema";
import type { CleaningRecordContent } from "@/domain/entity/cleaningRecord";

/**
 * 掃除の実施記録の保存先。どの操作も猫（`catId`）と掃除対象（`cleaningTargetId`）で絞る。
 * 実装は `src/features/cleaning/infrastructure/cleaningRecordRepository.ts`
 */
export interface CleaningRecordRepository {
  /** 実施記録の実施日時を読む。見つからない・猫がメモリーへ移されていれば null */
  findPerformedAt(
    catId: string,
    cleaningTargetId: string,
    id: string,
  ): Promise<Date | null>;
  /**
   * 実施記録を追加し、その ID を返す。`completeNotificationsDueBefore` を渡すと、
   * その日時より前の予定日の掃除の通知を同じ batch で完了にする。
   * 猫がメモリーへ移されていれば、どちらも行わず null
   */
  add(
    catId: string,
    cleaningTargetId: string,
    content: CleaningRecordContent,
    completeNotificationsDueBefore: Date | null,
    actor: RecordActor,
  ): Promise<string | null>;
  /** 実施記録を書き換える。見つからない・猫がメモリーへ移されていれば false。通知の扱いは `add` と同じ */
  update(
    catId: string,
    cleaningTargetId: string,
    id: string,
    content: CleaningRecordContent,
    completeNotificationsDueBefore: Date | null,
    actor: RecordActor,
  ): Promise<boolean>;
  /** 実施記録を論理削除する。見つからない・削除済み・猫がメモリーへ移されていれば false */
  remove(
    catId: string,
    cleaningTargetId: string,
    id: string,
    actor: RecordActor,
  ): Promise<boolean>;
}
