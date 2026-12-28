import { type SQL, sql } from "drizzle-orm";
import { foodProducts } from "@/db/schema";

/**
 * 商品（`foodProductIds`）がどれも保管庫にないときだけ真になる条件。ごはん記録・プリセットの書き込みで、
 * 確認の後に商品が保管庫へ移された場合に備えて使う。一部の明細だけが保存されないよう、同じ batch の
 * すべての文に効かせる。
 *
 * `allowedFoodProductIds` は、保管庫にあってもよい商品の ID を返すサブクエリー（編集する記録が
 * もともと使っている商品など）。商品の ID は、数によらずバインドパラメーター 1 個で済むよう JSON で渡す
 */
export function noArchivedFoodProductCondition(
  foodProductIds: string[],
  allowedFoodProductIds?: SQL,
) {
  return sql`NOT EXISTS (
    SELECT 1 FROM ${foodProducts}
    WHERE ${foodProducts.id} IN (SELECT value FROM json_each(${JSON.stringify(foodProductIds)}))
      AND ${foodProducts.archivedAt} IS NOT NULL${
        allowedFoodProductIds
          ? sql`
      AND ${foodProducts.id} NOT IN (${allowedFoodProductIds})`
          : sql``
      }
  )`;
}
