import { sharedElementTransition } from "@/presentation/shared/sharedElementTransition";

/** ねこ一覧と猫の詳細のあいだで、プロフィール画像を動かす ViewTransition の props */
export function catAvatarTransition(catId: string) {
  return sharedElementTransition(`cat-avatar-${catId}`);
}

/**
 * ねこ一覧と猫の詳細のあいだで、名前を動かす ViewTransition の props。
 * 文字の大きさがそろって変わるよう、包む要素の幅は文字に合わせておく
 */
export function catNameTransition(catId: string) {
  return sharedElementTransition(`cat-name-${catId}`);
}
