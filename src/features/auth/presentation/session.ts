import { cookies } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { cache } from "react";
import { getHouseholdForUser } from "@/features/households/infrastructure/queries";
import { SESSION_COOKIE_NAME } from "../domain/sessionToken";
import { getSessionUser } from "../infrastructure/sessions";
import { readSessionToken } from "./sessionToken";

/**
 * Cookie のセッショントークンからログイン中のユーザーを返す。Cookie がない場合に加え、
 * セッションが DB に存在しない・期限切れの場合（ログアウト済み、ローカル DB を
 * 作り直したあとの古い Cookie など）も null を返す。
 * レイアウトとページの両方から呼ばれるため、1 回のリクエストの中では結果を使い回す
 */
export const getCurrentUser = cache(async () => {
  const token = (await cookies()).get(SESSION_COOKIE_NAME)?.value;
  if (!token) {
    return null;
  }
  return getSessionUser(token);
});

/**
 * リクエストのセッショントークンからログイン中のユーザーを返す。ログインしていなければ null。
 * 写真の配信のような、画面とスマホアプリの両方が使う Route Handler は、`getCurrentUser` ではなくこれを使う
 */
export async function getRequestUser(request: Request) {
  const token = readSessionToken(request.headers);
  return token ? getSessionUser(token) : null;
}

/**
 * ログイン中のユーザーを返す。ログインしていなければ `/login` へリダイレクトする。
 * middleware でもセッションの有無を確認しているが、Server Action はどのパスへの
 * POST からでも呼べてしまうため、ページ・アクションの側でも必ずこれを通す
 */
export async function requireUser() {
  const user = await getCurrentUser();
  if (!user) {
    redirect("/login");
  }
  return user;
}

/**
 * ログイン中のユーザーが所属する家であることを確認し、ユーザーと家（家での権限を含む）を返す。
 * 存在しない家・所属していない家は区別せず 404 にする
 */
export async function requireHouseholdAccess(householdId: string) {
  const user = await requireUser();
  const household = await getHouseholdForUser(user.id, householdId);
  if (!household) {
    notFound();
  }
  return { user, household };
}
