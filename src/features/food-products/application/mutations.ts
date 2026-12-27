import {
  deleteMediaAssetsByRecord,
  type MediaEnv,
} from "@/features/media/infrastructure/storage";
import {
  type ArchiveFoodProductResult,
  type ChangeFoodProductResult,
  type DeleteFoodProductResult,
  isArchivedFoodProduct,
  toFoodProductContent,
} from "../domain/foodProduct";
import { FOOD_PRODUCT_MEDIA_TYPE } from "../domain/media";
import type { FoodProductFormInput } from "../domain/schema";
import { createFoodProductRepository } from "../infrastructure/foodProductRepository";
import {
  getFoodProductForUser,
  listFoodProductUsedIn,
} from "../infrastructure/queries";

/*
 * ごはん商品の保存（ユースケース）。画面（`../presentation/actions.ts`）と AI との接続（MCP）の
 * 両方から使う。家のメンバーであることはリポジトリの文の中で確かめる。MCP は Next.js（OpenNext）の
 * 外で動き `getCloudflareContext()` を使えないため、D1 は引数で受け取る
 */

/**
 * 家の商品を追加し、その ID を返す。ユーザーが家のメンバーでなければ追加せずに null。
 *
 * 商品は登録時に選んだ家に属する。登録後に家は変えられない（ほかの家のプリセット・
 * ごはん記録から参照されないようにするため）
 */
export async function createFoodProduct(
  userId: string,
  householdId: string,
  values: FoodProductFormInput,
  d1?: D1Database,
): Promise<string | null> {
  return createFoodProductRepository(d1).addForMember(
    userId,
    householdId,
    toFoodProductContent(values),
  );
}

/** 商品を編集・削除できなかった理由を、商品を読み直して確かめる */
async function changeFailureReason(
  userId: string,
  id: string,
  d1?: D1Database,
): Promise<ChangeFoodProductResult> {
  const product = await getFoodProductForUser(userId, id, d1);
  return product && isArchivedFoodProduct(product) ? "archived" : "notFound";
}

/**
 * ユーザーが所属する家の商品を更新する。別の家の商品は、存在しない商品と区別せずに `notFound`。
 * 保管庫の商品は更新せずに `archived`
 */
export async function updateFoodProduct(
  userId: string,
  id: string,
  values: FoodProductFormInput,
  d1?: D1Database,
): Promise<ChangeFoodProductResult> {
  const updated = await createFoodProductRepository(d1).updateForMember(
    userId,
    id,
    toFoodProductContent(values),
  );
  return updated ? "ok" : changeFailureReason(userId, id, d1);
}

/**
 * 家の商品を削除する。ユーザーが家のメンバーでない、または見つからなければ `notFound`。
 * 保管庫の商品は削除せずに `archived`。
 * 画像の削除と、記録・プリセットで使われていないかの確認は `deleteFoodProduct` で行う
 */
export async function deleteFoodProductForUser(
  userId: string,
  id: string,
  d1?: D1Database,
): Promise<ChangeFoodProductResult> {
  const removed = await createFoodProductRepository(d1).removeForMember(
    userId,
    id,
  );
  return removed ? "ok" : changeFailureReason(userId, id, d1);
}

/**
 * 家の商品を、商品画像ごと削除する。保管庫の商品・使われている商品は削除しない。
 *
 * ごはん記録から参照されている商品は ON DELETE 制約でこのまま削除すると失敗し、プリセットから
 * 参照されている商品を削除するとプリセットに壊れた参照（存在しない商品 ID）が残る。一覧でも削除できない
 * ことを先に表示しているが、一覧を開いた後に使われた・保管庫へ移された場合に備えて、ここでも確かめる
 */
export async function deleteFoodProduct(
  userId: string,
  id: string,
  env?: MediaEnv,
): Promise<DeleteFoodProductResult> {
  const product = await getFoodProductForUser(userId, id, env?.DB);
  if (!product) {
    return { status: "notFound" };
  }
  // 下の画像の削除より前に断る
  if (isArchivedFoodProduct(product)) {
    return { status: "archived" };
  }
  // 両方に使われているときは、ごはん記録を理由にする（プリセットを消しても削除できないため）
  const [usage] = (await listFoodProductUsedIn([id], env?.DB)).get(id) ?? [];
  if (usage) {
    return { status: "inUse", usage };
  }

  // 商品画像（R2 のオブジェクトと media_assets 行）を先に削除する。ほかの記録の削除と同じく、
  // R2 の削除に失敗したときは例外で止まり商品が残るため、もう一度削除し直せる（商品を先に削除すると、
  // 画像の削除に失敗したときに商品がなくなり、残った画像を誰も削除できなくなる）。
  // 引き換えに、画像の削除から下の商品の削除までの間に家から外された・保管庫へ移された場合は、画像だけが消えて
  // 商品が残る。R2 の削除は D1 のトランザクションに含められないため、孤立した画像を作らないことを
  // 優先した（`syncRecordMedia` と同じく、PR #257 のレビューで見送った）
  await deleteMediaAssetsByRecord(FOOD_PRODUCT_MEDIA_TYPE, id, env);
  // 最初の確認の後に家から外された場合に削除が通らないよう、所属は削除の文の中でも確かめる
  return { status: await deleteFoodProductForUser(userId, id, env?.DB) };
}

/**
 * 家の商品を保管庫に移す。ユーザーが家のメンバーでない、または見つからなければ `notFound`、
 * プリセットに使われていれば移さずに `usedInPreset`。すでに保管庫にあれば何もせずに `ok`
 */
export async function archiveFoodProduct(
  userId: string,
  id: string,
  d1?: D1Database,
): Promise<ArchiveFoodProductResult> {
  if (await createFoodProductRepository(d1).archiveForMember(userId, id)) {
    return "ok";
  }
  // 移せなかった理由を確かめる。家のほかのメンバーが先に移していたときは、移せたときと同じに扱う
  const product = await getFoodProductForUser(userId, id, d1);
  if (!product) {
    return "notFound";
  }
  return isArchivedFoodProduct(product) ? "ok" : "usedInPreset";
}

/**
 * 家の商品を保管庫から戻す。ユーザーが家のメンバーでない、または見つからなければ false。
 * すでに戻っていれば何もせずに true
 */
export async function restoreFoodProduct(
  userId: string,
  id: string,
  d1?: D1Database,
): Promise<boolean> {
  if (await createFoodProductRepository(d1).restoreForMember(userId, id)) {
    return true;
  }
  return (await getFoodProductForUser(userId, id, d1)) != null;
}
