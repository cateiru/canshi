import type { FeedingPresetContent } from "@/domain/entity/feedingPreset";

/**
 * ごはんプリセットの保存先。書き込みは、ユーザーがプリセットの家のメンバーであることを
 * 同じ文の中で確かめる（確認から書き込みまでの間に家から外された場合に、書き込みが通らないようにするため）。
 * 追加・書き換えでは、明細の商品が保管庫に移されていないことも同じように確かめる。
 * 実装は `src/features/feeding-presets/infrastructure/feedingPresetRepository.ts`
 */
export interface FeedingPresetRepository {
  /** ユーザーが所属する家のプリセットであれば、その家の ID を返す */
  findHouseholdIdForMember(userId: string, id: string): Promise<string | null>;
  /** 家にプリセットを明細ごと追加し、その ID を返す。ユーザーが家のメンバーでない・明細に保管庫の商品があれば null */
  addForMember(
    userId: string,
    householdId: string,
    content: FeedingPresetContent,
  ): Promise<string | null>;
  /**
   * プリセットを書き換え、明細を入れ直す。ユーザーが家のメンバーでない・明細に保管庫の商品がある・
   * 見つからなければ、何も書き換えずに false
   */
  updateForMember(
    userId: string,
    householdId: string,
    id: string,
    content: FeedingPresetContent,
  ): Promise<boolean>;
  /** プリセットを明細ごと削除する */
  removeForMember(
    userId: string,
    householdId: string,
    id: string,
  ): Promise<void>;
}
