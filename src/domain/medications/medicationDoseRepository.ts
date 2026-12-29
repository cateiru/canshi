import type { RecordActor } from "@/db/schema";
import type { MedicationDoseContent } from "@/domain/entity/medicationDose";

/**
 * 投薬実績の保存先。どの操作も猫（`catId`）と服薬予定（`medicationId`）で絞る。
 * 実装は `src/features/medications/infrastructure/medicationDoseRepository.ts`
 */
export interface MedicationDoseRepository {
  /**
   * 投薬実績を追加し、その ID を返す。服薬予定がこの猫のもので、削除されていないときだけ追加し、
   * そうでなければ null（確認の後に服薬予定が論理削除された・猫がメモリーへ移された場合も追加しない）
   */
  add(
    catId: string,
    medicationId: string,
    content: MedicationDoseContent,
    actor: RecordActor,
  ): Promise<string | null>;
  /** 投薬実績を書き換える。見つからない・猫がメモリーへ移されていれば false */
  update(
    catId: string,
    medicationId: string,
    id: string,
    content: MedicationDoseContent,
    actor: RecordActor,
  ): Promise<boolean>;
  /** 投薬実績を論理削除する。見つからない・削除済み・猫がメモリーへ移されていれば false */
  remove(
    catId: string,
    medicationId: string,
    id: string,
    actor: RecordActor,
  ): Promise<boolean>;
}
