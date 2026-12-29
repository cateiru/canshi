import type { CatValues, NewCatValues } from "@/domain/entity/cat";
import { createCatRepository } from "@/infrastructure/cats/catRepository";
import {
  deleteMediaAssetsByCat,
  type MediaEnv,
} from "@/infrastructure/media/storage";

/*
 * 猫の保存（ユースケース）。画面が使う GraphQL（`src/features/cats/presentation/graphql.ts`）と、AI との接続（MCP）の両方から使う
 */

/**
 * 猫を登録する。登録先の家は、ユーザーが所属する家でなければならない。
 * 登録した猫の ID を返し、所属していない家なら null を返す
 */
export async function createCatForUser(
  userId: string,
  values: NewCatValues,
  d1: D1Database,
): Promise<string | null> {
  return createCatRepository(d1).addForMember(userId, values);
}

/**
 * 猫のプロフィールを更新する。猫を飼う家は登録後は変えられないため、`values` に含めない。
 * ユーザーが猫の家に所属していない・猫が見つからなければ false を返す
 */
export async function updateCatForUser(
  catId: string,
  userId: string,
  values: CatValues,
  d1: D1Database,
): Promise<boolean> {
  return createCatRepository(d1).updateForMember(userId, catId, values);
}

/**
 * 猫をメモリーへ移す（`memorialDate` はメモリーへ移した日、YYYY-MM-DD）。まだ終わっていない通知を閉じ、
 * AI との接続からこの猫への書き込みの許可を外す（`src/domain/cats/memorial.ts` 参照）。
 * ユーザーが猫の家に所属していない・猫が見つからない・すでにメモリーへ移していれば false を返す
 */
export async function memorializeCatForUser(
  catId: string,
  userId: string,
  memorialDate: string,
  d1: D1Database,
): Promise<boolean> {
  return createCatRepository(d1).memorializeForMember(
    userId,
    catId,
    memorialDate,
  );
}

/**
 * メモリーへ移した猫を元に戻す。閉じた通知・外した AI との接続の書き込みの許可は戻さない。
 * ユーザーが猫の家に所属していない・猫が見つからない・メモリーへ移していなければ false を返す
 */
export async function restoreCatFromMemorialForUser(
  catId: string,
  userId: string,
  d1: D1Database,
): Promise<boolean> {
  return createCatRepository(d1).restoreFromMemorialForMember(userId, catId);
}

/**
 * 猫の避妊・去勢手術の状況を「済」にする（避妊・去勢の通院記録を追加したときの確認で「はい」を選んだ場合）。
 * ほかのプロフィールの項目は変えない。ユーザーが猫の家に所属していない・猫が見つからなければ false を返す
 */
export async function markCatNeuteredForUser(
  catId: string,
  userId: string,
  d1: D1Database,
): Promise<boolean> {
  return createCatRepository(d1).markNeuteredForMember(userId, catId);
}

/**
 * 猫を、紐付くメディア（R2 のオブジェクトと media_assets 行）・記録・通知ごと削除する。
 * 支出記録は家計簿として残し、この猫との紐付けだけを外す。
 * ユーザーが猫を参照できることは呼び出し側で確かめる
 */
export async function deleteCatForUser(
  userId: string,
  id: string,
  env: MediaEnv,
): Promise<void> {
  // media_assets.cat_id が cats.id を参照しているため、猫に紐付くメディア（R2 のオブジェクトと行）を
  // 先に削除する。R2 の削除に失敗した場合はここで例外になり、猫と記録は残る
  await deleteMediaAssetsByCat(id, env);
  await createCatRepository(env.DB).removeForUser(userId, id);
}
