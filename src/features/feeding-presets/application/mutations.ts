import { HOUSEHOLD_NOT_ALLOWED_ERROR } from "@/features/cats/domain/cat";
import { isArchivedFoodProduct } from "@/features/food-products/domain/foodProduct";
import { ARCHIVED_FOOD_PRODUCT_SELECTED_ERROR } from "@/features/food-products/domain/labels";
import { listFoodProductsByIds } from "@/features/food-products/infrastructure/queries";
import {
  type FeedingPresetContent,
  feedingPresetFoodProductIds,
  toFeedingPresetContent,
} from "../domain/feedingPreset";
import type { FeedingPresetFormInput } from "../domain/schema";
import { createFeedingPresetRepository } from "../infrastructure/feedingPresetRepository";

/*
 * ごはんプリセットの保存・削除（ユースケース）。画面（GraphQL）と AI との接続（MCP）の両方から使う。
 * 家のメンバーであることはリポジトリの文の中で確かめる
 */

const FEEDING_PRESET_NOT_FOUND_ERROR = "プリセットが見つかりませんでした";

const PRODUCT_NOT_FOUND_ERROR = "選択された商品が見つかりませんでした";

/**
 * 家に追加できなかったときは `householdError`、それ以外の失敗は `error`。
 * 商品を選び直せば保存できるときは、`field` に明細（`items`）を入れる
 */
export type SaveFeedingPresetResult =
  | { id: string }
  | { householdError: string }
  | { error: string; field?: "items" };

/**
 * 明細の商品をプリセットに使えない理由。プリセットと同じ家の商品で、保管庫にないものに限る。
 * すべて使えれば null
 */
async function findProductsError(
  householdId: string,
  content: FeedingPresetContent,
  d1: D1Database,
): Promise<string | null> {
  const foodProductIds = feedingPresetFoodProductIds(content);
  const products = await listFoodProductsByIds(householdId, foodProductIds, d1);
  if (products.length !== foodProductIds.length) {
    return PRODUCT_NOT_FOUND_ERROR;
  }
  return products.some(isArchivedFoodProduct)
    ? ARCHIVED_FOOD_PRODUCT_SELECTED_ERROR
    : null;
}

/** 家のプリセットを追加する。明細はその家の、保管庫にない商品に限る。登録後に家は変えられない */
export async function createFeedingPreset(
  userId: string,
  householdId: string,
  data: FeedingPresetFormInput,
  d1: D1Database,
): Promise<SaveFeedingPresetResult> {
  const content = toFeedingPresetContent(data);
  const productsError = await findProductsError(householdId, content, d1);
  if (productsError) {
    return { error: productsError, field: "items" };
  }

  const id = await createFeedingPresetRepository(d1).addForMember(
    userId,
    householdId,
    content,
  );
  if (id == null) {
    // 最初の確認の後に商品が保管庫へ移された場合も、リポジトリの文の中の確認で追加されない
    const error = await findProductsError(householdId, content, d1);
    return error
      ? { error, field: "items" }
      : { householdError: HOUSEHOLD_NOT_ALLOWED_ERROR };
  }
  return { id };
}

/**
 * ユーザーが所属する家のプリセットを更新する。別の家のプリセットは、存在しない
 * プリセットと区別せずに扱う
 */
export async function updateFeedingPreset(
  userId: string,
  id: string,
  data: FeedingPresetFormInput,
  d1: D1Database,
): Promise<SaveFeedingPresetResult> {
  const repository = createFeedingPresetRepository(d1);
  const householdId = await repository.findHouseholdIdForMember(userId, id);
  if (!householdId) {
    return { error: FEEDING_PRESET_NOT_FOUND_ERROR };
  }
  const content = toFeedingPresetContent(data);
  const productsError = await findProductsError(householdId, content, d1);
  if (productsError) {
    return { error: productsError, field: "items" };
  }

  // 最初の確認の後に家から外された・商品が保管庫へ移された場合は、リポジトリの文の中の確認で書き換わらない
  if (!(await repository.updateForMember(userId, householdId, id, content))) {
    const error = await findProductsError(householdId, content, d1);
    return error
      ? { error, field: "items" }
      : { error: FEEDING_PRESET_NOT_FOUND_ERROR };
  }
  return { id };
}

/**
 * 家のプリセットを `ids` の順に並べ替える。同時に並べ替えたときは、後から保存した順になる。
 * 並べ替えるプリセットがなければ false
 */
export async function reorderFeedingPresets(
  userId: string,
  householdId: string,
  ids: string[],
  d1: D1Database,
): Promise<boolean> {
  return createFeedingPresetRepository(d1).reorderForMember(
    userId,
    householdId,
    ids,
  );
}

/**
 * ユーザーが所属する家のプリセットを削除する。見つからなければ false。
 * 確認の後に家から外された場合は、削除せずに true を返す（画面では一覧から消えるため）
 */
export async function deleteFeedingPreset(
  userId: string,
  id: string,
  d1: D1Database,
): Promise<boolean> {
  const repository = createFeedingPresetRepository(d1);
  const householdId = await repository.findHouseholdIdForMember(userId, id);
  if (!householdId) {
    return false;
  }
  await repository.removeForMember(userId, householdId, id);
  return true;
}
