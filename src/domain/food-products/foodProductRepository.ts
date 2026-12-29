import type { CatalogPackageSize } from "@/db/schema";
import type { FoodProductContent } from "@/domain/entity/foodProduct";

/**
 * ごはん商品の保存先。どの操作も、ユーザーが家のメンバーであることを同じ文の中で確かめる
 * （確認から書き込みまでの間に家から外された場合に、書き込みが通らないようにするため）。
 * 実装は `src/features/food-products/infrastructure/foodProductRepository.ts`
 */
export interface FoodProductRepository {
  /** 家の商品を追加し、その ID を返す。ユーザーが家のメンバーでなければ追加せずに null */
  addForMember(
    userId: string,
    householdId: string,
    content: FoodProductContent,
  ): Promise<string | null>;
  /**
   * 共通のごはん商品の内容を写して家の商品を追加し、その ID を返す。ユーザーが家のメンバーでない、
   * 共通のごはん商品か選んだ内容量が見つからない、または同じ家にすでに追加済みのときは追加せずに null
   */
  addFromCatalogForMember(
    userId: string,
    householdId: string,
    catalogFoodProductId: string,
    packageSize: CatalogPackageSize,
  ): Promise<string | null>;
  /** ユーザーが所属する家の商品を書き換える。別の家の商品・保管庫の商品・見つからなければ false */
  updateForMember(
    userId: string,
    id: string,
    content: FoodProductContent,
  ): Promise<boolean>;
  /** ユーザーが所属する家の商品を削除する。別の家の商品・保管庫の商品・見つからなければ false */
  removeForMember(userId: string, id: string): Promise<boolean>;
  /**
   * ユーザーが所属する家の商品を保管庫に移す。別の家の商品・プリセットに使われている商品・
   * すでに保管庫にある商品・見つからなければ false
   */
  archiveForMember(userId: string, id: string): Promise<boolean>;
  /** ユーザーが所属する家の商品を保管庫から戻す。別の家の商品・保管庫にない・見つからなければ false */
  restoreForMember(userId: string, id: string): Promise<boolean>;
}
