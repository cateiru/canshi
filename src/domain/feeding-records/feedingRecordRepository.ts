import type { RecordActor } from "@/db/schema";
import type {
  FeedingRecordContent,
  FeedingRecordFoodProduct,
} from "@/domain/entity/feedingRecord";

/**
 * ごはん記録の保存先。実装は `src/features/feeding-records/infrastructure/feedingRecordRepository.ts`。
 *
 * 明細の商品は保存前に猫の家の商品か確かめている。猫を飼う家は登録後は変えられないが、
 * 確認と保存の間に猫の家が変わっても別の家の商品が記録に入らないよう、念のため追加・更新は猫が
 * 確認した時点の家（`householdId`）にいるときだけ行う。確認の後に商品が保管庫へ移された場合に備えて、
 * 保管庫の商品を新しく選んでいないこと（記録がもともと使っている商品は除く）も確かめる
 */
export interface FeedingRecordRepository {
  /** 指定した商品を読む（家では絞らない） */
  findFoodProducts(ids: string[]): Promise<FeedingRecordFoodProduct[]>;
  /** 猫の記録の日時を読む。見つからなければ null */
  findOccurredAtForCat(catId: string, id: string): Promise<Date | null>;
  /**
   * 記録を明細ごと追加し、その ID を返す。猫が `householdId` の家にいない・メモリーへ移されている・
   * 保管庫の商品を選んでいれば null。
   * `completeNotifications` なら、家の未対応のごはんの時間の通知を同じ batch で完了にする
   */
  addWhileCatInHousehold(
    catId: string,
    householdId: string,
    content: FeedingRecordContent,
    completeNotifications: boolean,
    actor: RecordActor,
  ): Promise<string | null>;
  /**
   * 記録を書き換え、明細を入れ直す。猫が `householdId` の家にいない・メモリーへ移されている・
   * 保管庫の商品を新しく選んでいれば false
   */
  updateWhileCatInHousehold(
    catId: string,
    householdId: string,
    id: string,
    content: FeedingRecordContent,
    completeNotifications: boolean,
    actor: RecordActor,
  ): Promise<boolean>;
  /** 猫の記録を論理削除する（明細は残す）。見つからない・削除済み・猫がメモリーへ移されていれば false */
  remove(catId: string, id: string, actor: RecordActor): Promise<boolean>;
}
