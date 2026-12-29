import type { FoodProduct } from "@/db/schema";
import type { FoodProductUsage } from "@/domain/food-products/labels";
import type { FoodProductFormInput } from "@/domain/food-products/schema";

/**
 * ごはん商品（エンティティ）。家（`householdId`）に属する。登録後に家は変えられない
 * （ほかの家のプリセット・ごはん記録から参照されないようにするため）
 */
export type { FoodProduct };

/**
 * 商品が保管庫にあるか。保管庫の商品は、一覧と、ごはん記録・プリセットの選択肢に出さず、
 * 保管庫から戻すまで編集・削除できない。過去のごはん記録には、これまでどおり表示する
 */
export function isArchivedFoodProduct(
  product: Pick<FoodProduct, "archivedAt">,
): boolean {
  return product.archivedAt != null;
}

/** 商品の編集・削除の結果。保管庫にある商品は編集・削除せずに `archived` */
export type ChangeFoodProductResult = "ok" | "notFound" | "archived";

/** 削除の結果。使われている商品は削除せずに、何に使われているかを返す */
export type DeleteFoodProductResult =
  | { status: ChangeFoodProductResult }
  | { status: "inUse"; usage: FoodProductUsage };

/** 保管庫への移動の結果。プリセットに使われている商品は移さずに `usedInPreset` */
export type ArchiveFoodProductResult = "ok" | "notFound" | "usedInPreset";

/** ごはん商品の中身。ID・家・共通のごはん商品の追加元・作成日時・保管庫に移した日時を除いたもの */
export type FoodProductContent = Pick<
  FoodProduct,
  | "name"
  | "manufacturer"
  | "amountUnit"
  | "kcalPer100g"
  | "packageAmountG"
  | "packageUnit"
  | "nutritionType"
  | "textureType"
  | "lifeStages"
  | "targetBreed"
>;

/** 入力からごはん商品の中身を作る */
export function toFoodProductContent(
  data: FoodProductFormInput,
): FoodProductContent {
  return {
    name: data.name,
    manufacturer: data.manufacturer,
    amountUnit: data.amountUnit,
    kcalPer100g: data.kcalPer100g,
    packageAmountG: data.packageAmountG,
    packageUnit: data.packageUnit,
    nutritionType: data.nutritionType,
    textureType: data.textureType,
    lifeStages: data.lifeStages,
    targetBreed: data.targetBreed,
  };
}
