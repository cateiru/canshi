import type { Cat } from "@/db/schema";
import { isMemorialCat } from "@/domain/cats/memorial";
import type { GraphqlContext } from "@/features/graphql/presentation/context";
import {
  memorialCatError,
  notFoundError,
} from "@/features/graphql/presentation/errors";
import { getCatForUser } from "@/features/households/infrastructure/queries";

/**
 * ログイン中のユーザーが参照できる猫を返す。猫の ID を引数で受け取るリゾルバーは、必ずこれか
 * `requireWritableCat` を通す。存在しない猫と、別の家の猫は区別せず「見つからない」にする
 */
export async function requireCat(
  { user, env }: GraphqlContext,
  catId: string,
): Promise<Cat> {
  const cat = await getCatForUser(user.id, catId, env.DB);
  if (!cat) {
    throw notFoundError("ねこ");
  }
  return cat;
}

/** `requireCat` に加えて、記録や設定を変えられる猫（メモリーへ移していない猫）であることを確かめる */
export async function requireWritableCat(
  ctx: GraphqlContext,
  catId: string,
): Promise<Cat> {
  const cat = await requireCat(ctx, catId);
  if (isMemorialCat(cat)) {
    throw memorialCatError();
  }
  return cat;
}
