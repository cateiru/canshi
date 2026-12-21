"use server";

import { requireUser } from "@/features/auth/presentation/session";
import { FOOD_PRODUCT_MEDIA_TYPE } from "@/features/food-products/domain/media";
import { getHouseholdForUser } from "@/features/households/infrastructure/queries";
import { readFormHouseholdId } from "@/features/households/presentation/formHousehold";
import { listMediaAssetsByRecord } from "@/features/media/infrastructure/queries";
import {
  readMediaObject,
  storeMediaAsset,
} from "@/features/media/infrastructure/storage";
import type { SubmitRedirect } from "@/features/navigation/types";
import { logError } from "@/features/shared/logError";
import { addCatalogFoodProductToHousehold } from "../application/mutations";
import { CATALOG_FOOD_PRODUCT_MEDIA_TYPE } from "../domain/media";
import { parsePackageSizeValue } from "../domain/packageSizes";
import {
  getCatalogFoodProduct,
  listAddedCatalogFoodProducts,
} from "../infrastructure/queries";

/**
 * 追加できたら（追加済みのときも）`redirectTo` に家のごはん商品一覧を返し、クライアント
 * （`useSubmitActionState`）が遷移する。サーバーでリダイレクトすると履歴が積み増され、
 * 一覧から戻ると検索ページに戻ってしまうため、送信後の遷移はほかのフォームと揃える
 */
export type AddCatalogFoodProductState = SubmitRedirect & { error?: string };

/**
 * 共通のごはん商品の画像を、家に追加した商品の画像として保存し直す。家の商品の画像は家ごとに
 * 差し替え・削除できるため、R2 のオブジェクトを共有せず、通常のアップロードと同じ経路
 * （メタデータの除去・サムネイルの作成・保存容量の確認）で別のオブジェクトにする
 */
async function copyCatalogImage(
  catalogFoodProductId: string,
  foodProductId: string,
) {
  const [image] = await listMediaAssetsByRecord(
    CATALOG_FOOD_PRODUCT_MEDIA_TYPE,
    catalogFoodProductId,
  );
  if (!image) {
    return;
  }
  const file = await readMediaObject(image.objectKey);
  if (!file) {
    return;
  }
  await storeMediaAsset({
    recordType: FOOD_PRODUCT_MEDIA_TYPE,
    recordId: foodProductId,
    catId: null,
    file,
  });
}

/**
 * 共通のごはん商品を、フォームの `householdId` の家のごはん商品として追加する。内容を写して
 * 新しい商品を作るため、追加した後は手動で登録した商品と同じく自由に編集できる。
 * 内容量はフォームの `packageSize`（`toPackageSizeValue`）で選んだ候補にする。
 * 同じ家にはすでに追加した商品を重ねて追加しない（別の内容量を選んでも追加しない）。
 * 追加できたら（追加済みのときも）家のごはん商品一覧（`returnToHousehold` があればその家の一覧）を
 * `redirectTo` で返す。追加済みの商品が保管庫にあるときは、理由を返す
 */
export async function addCatalogFoodProductAction(
  catalogFoodProductId: string,
  _prevState: AddCatalogFoodProductState,
  formData: FormData,
): Promise<AddCatalogFoodProductState> {
  const user = await requireUser();
  const householdId = readFormHouseholdId(formData);
  if (!householdId) {
    return { error: "追加先の家を選び直してください" };
  }
  const packageSize = parsePackageSizeValue(formData.get("packageSize"));
  if (!packageSize) {
    return { error: "内容量を選び直してください" };
  }

  const createdId = await addCatalogFoodProductToHousehold(
    user.id,
    householdId,
    catalogFoodProductId,
    packageSize,
  );
  const returnTo = formData.get("returnToHousehold")
    ? `/food-products?householdId=${encodeURIComponent(householdId)}`
    : "/food-products";
  if (!createdId) {
    if (await getHouseholdForUser(user.id, householdId)) {
      // すでに追加済みなら、追加できたときと同じく一覧へ移動する（画像も追加済みのものを使う）。
      // 保管庫にあるときは一覧に出ないため、移動せずに理由を返す
      const added = (await listAddedCatalogFoodProducts(householdId)).get(
        catalogFoodProductId,
      );
      if (added) {
        return added.isArchived
          ? {
              error:
                "この商品は保管庫にあります。使うときは保管庫から戻してください",
            }
          : { redirectTo: returnTo };
      }
      // 家に所属していて商品もあるなら、選んだ内容量が候補になかった
      if (await getCatalogFoodProduct(catalogFoodProductId)) {
        return {
          error:
            "選んだ内容量は候補から外れました。ページを読み込み直して選び直してください",
        };
      }
    }
    return {
      error:
        "追加できませんでした。商品が削除されたか、選んだ家に所属していない可能性があります",
    };
  }

  try {
    await copyCatalogImage(catalogFoodProductId, createdId);
  } catch (error) {
    // 画像を保存できなくても（保存容量の上限など）、商品は追加したままにする。
    // 画像は追加した後に商品の編集から登録し直せる
    logError("共通のごはん商品の画像を保存できませんでした", error);
  }

  return { redirectTo: returnTo };
}
