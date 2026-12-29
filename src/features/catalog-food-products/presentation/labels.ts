import type { AddCatalogFoodProductFailure } from "@/application/catalog-food-products/mutations";

/** 共通のごはん商品を家に追加できなかったときの文言 */
export const ADD_CATALOG_FOOD_PRODUCT_ERROR: Record<
  AddCatalogFoodProductFailure,
  string
> = {
  archived: "この商品は保管庫にあります。使うときは保管庫から戻してください",
  packageSizeNotFound:
    "選んだ内容量は候補から外れました。ページを読み込み直して選び直してください",
  notFound:
    "追加できませんでした。商品が削除されたか、選んだ家に所属していない可能性があります",
};
