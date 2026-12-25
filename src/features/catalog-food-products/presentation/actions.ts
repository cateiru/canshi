"use server";

import { requireUser } from "@/features/auth/presentation/session";
import { readFormHouseholdId } from "@/features/households/presentation/formHousehold";
import type { SubmitRedirect } from "@/features/navigation/types";
import { addCatalogFoodProductToHousehold } from "../application/mutations";
import { parsePackageSizeValue } from "../domain/packageSizes";
import { ADD_CATALOG_FOOD_PRODUCT_ERROR } from "./labels";

/**
 * 追加できたら（追加済みのときも）`redirectTo` に家のごはん商品一覧を返し、クライアント
 * （`useSubmitActionState`）が遷移する。サーバーでリダイレクトすると履歴が積み増され、
 * 一覧から戻ると検索ページに戻ってしまうため、送信後の遷移はほかのフォームと揃える
 */
export type AddCatalogFoodProductState = SubmitRedirect & { error?: string };

/**
 * 共通のごはん商品を、フォームの `householdId` の家のごはん商品として追加する。内容を写して
 * 新しい商品を作るため、追加した後は手動で登録した商品と同じく自由に編集できる。
 * 内容量はフォームの `packageSize`（`toPackageSizeValue`）で選んだ候補にする。
 * 追加できたら（追加済みのときも）家のごはん商品一覧（`returnToHousehold` があればその家の一覧）を
 * `redirectTo` で返す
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

  const result = await addCatalogFoodProductToHousehold(
    user.id,
    householdId,
    catalogFoodProductId,
    packageSize,
  );
  if ("failure" in result) {
    return { error: ADD_CATALOG_FOOD_PRODUCT_ERROR[result.failure] };
  }
  return {
    redirectTo: formData.get("returnToHousehold")
      ? `/food-products?householdId=${encodeURIComponent(householdId)}`
      : "/food-products",
  };
}
