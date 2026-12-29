import type { GraphqlContext } from "@/features/graphql/presentation/context";
import { notFoundError } from "@/features/graphql/presentation/errors";
import { getHouseholdForUser } from "@/infrastructure/households/queries";

/** ログイン中のユーザーが所属する家と、その家での権限 */
export type ViewerHousehold = NonNullable<
  Awaited<ReturnType<typeof getHouseholdForUser>>
>;

/**
 * ログイン中のユーザーが所属する家を返す。家の ID を引数で受け取るリゾルバーは、必ずこれを通す。
 * 存在しない家と、所属していない家は区別せず「見つからない」にする
 */
export async function requireHousehold(
  { user, env }: GraphqlContext,
  householdId: string,
): Promise<ViewerHousehold> {
  const household = await getHouseholdForUser(user.id, householdId, env.DB);
  if (!household) {
    throw notFoundError("家");
  }
  return household;
}
