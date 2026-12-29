/**
 * 猫の編集フォーム・アカウント設定のプロフィールが送る画像（猫のプロフィール画像・ユーザーのアイコン画像）の
 * フィールド。入力欄（`ProfileImageField`）と、保存する処理（`saveCatProfile`・`saveUserProfile`）の
 * 両方から参照する
 */

/** プロフィール画像をどうするか（`keep`・`set`・`remove`） */
export const PROFILE_IMAGE_ACTION_FIELD = "profileImageAction";

/** 新しいプロフィール画像として切り抜いてアップロードした下書きの asset ID */
export const PROFILE_IMAGE_ASSET_ID_FIELD = "profileImageAssetId";

const ASSET_ID_PATTERN = /^[A-Za-z0-9_-]+$/;

/**
 * フォームから、GraphQL の入力に入れる画像の ID を取り出す。変えないなら undefined（省略）、外すなら null。
 * フィールドがない・値が不正な場合は変えないものとして扱い、意図せず画像を消さないようにする
 */
export function readProfileImageId(
  formData: FormData,
): string | null | undefined {
  const action = formData.get(PROFILE_IMAGE_ACTION_FIELD);
  if (action === "remove") {
    return null;
  }
  const assetId = formData.get(PROFILE_IMAGE_ASSET_ID_FIELD);
  return action === "set" &&
    typeof assetId === "string" &&
    ASSET_ID_PATTERN.test(assetId)
    ? assetId
    : undefined;
}

export type ProfileImageChange =
  { type: "keep" } | { type: "set"; assetId: string } | { type: "remove" };

/** GraphQL の入力の画像の ID を、変更の内容にする。省略なら変えず、null なら外し、ID ならその画像にする */
export function toProfileImageChange(
  assetId: string | null | undefined,
): ProfileImageChange {
  if (assetId === undefined) {
    return { type: "keep" };
  }
  return assetId === null ? { type: "remove" } : { type: "set", assetId };
}
