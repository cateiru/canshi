import type { MemoLabelContent } from "@/domain/entity/memoLabel";

/**
 * メモのラベルの保存先。書き込みは、ユーザーがラベルの家のメンバーであることを
 * 同じ文の中で確かめる（確認から書き込みまでの間に家から外された場合に、書き込みが通らないようにするため）。
 * 実装は `src/features/memo-records/infrastructure/memoLabelRepository.ts`
 */
export interface MemoLabelRepository {
  /** 家にラベルを追加し、その ID を返す。ユーザーが家のメンバーでない・同じ名前のラベルがあれば null */
  addForMember(
    userId: string,
    householdId: string,
    content: MemoLabelContent,
  ): Promise<string | null>;
  /** ラベルを書き換える。ユーザーが家のメンバーでない・見つからない・同じ名前の別のラベルがあれば false */
  updateForMember(
    userId: string,
    id: string,
    content: MemoLabelContent,
  ): Promise<boolean>;
  /**
   * メモに付いていないラベルを削除する。ユーザーが家のメンバーでない・見つからない・
   * 削除していないメモに付いていれば false
   */
  removeUnusedForMember(userId: string, id: string): Promise<boolean>;
}
