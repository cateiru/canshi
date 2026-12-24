import type { MediaAsset } from "@/db/schema";
import { CATALOG_FOOD_PRODUCT_MEDIA_TYPE } from "@/features/catalog-food-products/domain/media";
import { isMemorialCat } from "@/features/cats/domain/memorial";
import { EXPENSE_MEDIA_TYPE } from "@/features/expenses/domain/media";
import { FOOD_PRODUCT_MEDIA_TYPE } from "@/features/food-products/domain/media";
import {
  getCatForUser,
  getHouseholdForUser,
  sharesHousehold,
} from "@/features/households/infrastructure/queries";
import { USER_ICON_MEDIA_TYPE } from "@/features/users/domain/media";
import { PENDING_MEDIA_RECORD_TYPE } from "../domain/recordTypes";
import {
  type MediaRecordOwner,
  resolveMediaRecordOwner,
} from "../infrastructure/recordOwner";

type AccessCheckedAsset = Pick<
  MediaAsset,
  "catId" | "recordType" | "recordId" | "uploadedByUserId"
>;

/**
 * ユーザーが添付先のレコードを扱えるかを判定する。家に属するレコード（支出・ごはん商品）は
 * その家に、猫に紐付くレコードはその猫の家に所属していることを求める。どちらでもないレコードは
 * 家に関係なくログイン中のユーザーなら許可する（今はそのようなレコードの種別はない）
 */
export async function canAccessMediaRecordOwner(
  userId: string,
  owner: MediaRecordOwner,
  d1?: D1Database,
): Promise<boolean> {
  if (owner.householdId !== undefined) {
    return (
      owner.householdId != null &&
      (await getHouseholdForUser(userId, owner.householdId, d1)) != null
    );
  }
  if (owner.catId != null) {
    return (await getCatForUser(userId, owner.catId, d1)) != null;
  }
  return true;
}

/**
 * ユーザーが添付先のレコードに、新しく添付を加えてよいかを判定する。参照できるレコードのうち、
 * メモリーへ移した猫に紐付くレコード・保管庫のごはん商品には加えない
 */
export async function canAttachToMediaRecordOwner(
  userId: string,
  owner: MediaRecordOwner,
  d1?: D1Database,
): Promise<boolean> {
  if (owner.householdId === undefined && owner.catId != null) {
    const cat = await getCatForUser(userId, owner.catId, d1);
    return cat != null && !isMemorialCat(cat);
  }
  return !owner.isReadOnly && canAccessMediaRecordOwner(userId, owner, d1);
}

/**
 * ユーザーがメディアを参照してよいかを判定する。
 *
 * - 記録に紐付く前の下書きは、アップロードした本人だけに許可する
 * - ユーザーのアイコン画像は、本人と、同じ家に所属するメンバーに許可する
 * - 共通のごはん商品の画像は、どの家のユーザーも検索で見るため、ログイン中のユーザーなら許可する
 * - 支出の添付・ごはん商品の画像は、支出・商品の家に所属していることを求める
 * - 猫に紐付くメディアは、その猫の家に所属していることを求める
 * - それ以外の猫に紐付かないメディア（開発確認用のアップロード）は、ログイン中のユーザーなら許可する
 */
export async function canAccessMediaAsset(
  userId: string,
  asset: AccessCheckedAsset,
  d1?: D1Database,
): Promise<boolean> {
  if (asset.recordType === PENDING_MEDIA_RECORD_TYPE) {
    return asset.uploadedByUserId === userId;
  }
  if (asset.recordType === USER_ICON_MEDIA_TYPE) {
    return sharesHousehold(userId, asset.recordId, d1);
  }
  if (asset.recordType === CATALOG_FOOD_PRODUCT_MEDIA_TYPE) {
    return true;
  }
  if (
    asset.recordType === EXPENSE_MEDIA_TYPE ||
    asset.recordType === FOOD_PRODUCT_MEDIA_TYPE
  ) {
    const owner = await resolveMediaRecordOwner(
      asset.recordType,
      asset.recordId,
      d1,
    );
    return owner != null && canAccessMediaRecordOwner(userId, owner, d1);
  }
  if (asset.catId == null) {
    return true;
  }
  return (await getCatForUser(userId, asset.catId, d1)) != null;
}

/**
 * ユーザーがメディアを削除してよいかを判定する。ユーザーのアイコン画像は、同じ家のメンバーでも
 * 本人以外には削除させない。共通のごはん商品の画像は管理画面（と、AI との接続での差し替え）
 * だけが削除し、メインアプリのユーザーには削除させない。メモリーへ移した猫のメディアと、保管庫の
 * ごはん商品の画像も削除させない。
 * それ以外は参照できるメディアなら削除できる
 */
export async function canDeleteMediaAsset(
  userId: string,
  asset: AccessCheckedAsset,
  d1?: D1Database,
): Promise<boolean> {
  if (asset.recordType === CATALOG_FOOD_PRODUCT_MEDIA_TYPE) {
    return false;
  }
  if (asset.recordType === USER_ICON_MEDIA_TYPE) {
    return asset.recordId === userId;
  }
  // メモリーへ移した猫の記録・プロフィールの写真は、参照はできても削除はさせない
  if (asset.catId != null) {
    const cat = await getCatForUser(userId, asset.catId, d1);
    if (cat != null && isMemorialCat(cat)) {
      return false;
    }
  }
  // 保管庫のごはん商品の画像も、参照はできても、保管庫から戻すまで削除はさせない
  if (asset.recordType === FOOD_PRODUCT_MEDIA_TYPE) {
    const owner = await resolveMediaRecordOwner(
      asset.recordType,
      asset.recordId,
      d1,
    );
    return owner != null && canAttachToMediaRecordOwner(userId, owner, d1);
  }
  return canAccessMediaAsset(userId, asset, d1);
}
