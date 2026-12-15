"use server";

import { getCloudflareContext } from "@opennextjs/cloudflare";
import { revalidatePath } from "next/cache";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import {
  encodeTourCookie,
  TOUR_COOKIE_NAME,
  welcomeOnLogin,
} from "@/features/tour/domain/tour";
import { tourCookieOptions } from "@/features/tour/presentation/tourState";
import { loginWithEmail } from "../application/login";
import { sanitizeCallbackUrl } from "../domain/callbackUrl";
import {
  SESSION_COOKIE_NAME,
  sessionCookieOptions,
} from "../domain/sessionToken";
import { isDevelopmentLoginEnabled } from "../infrastructure/developmentLogin";
import {
  deleteSession,
  deleteUserSession,
  deleteUserSessions,
} from "../infrastructure/sessions";
import { pathAfterLogout } from "./logoutRedirect";
import { requireUser } from "./session";

/**
 * 開発環境（`next dev`）と、`DANGEROUSLY_ENABLE_DEVELOPMENT_LOGIN` を有効にした
 * Worker Previews だけで使えるログイン。Auth0 を通さず、入力した
 * メールアドレスでログインする（e2e・VRT もこれを使う）。本番では
 * `isDevelopmentLoginEnabled` が false になるため、常にエラーになる
 */
export async function developmentLoginAction(
  formData: FormData,
): Promise<void> {
  const { env } = getCloudflareContext();
  if (!isDevelopmentLoginEnabled(env)) {
    throw new Error("開発用のログインは使えません");
  }
  const email = formData.get("email");
  if (typeof email !== "string" || !email.includes("@")) {
    throw new Error("メールアドレスを入力してください");
  }

  const { token, expiresAt, userId, isNewUser } = await loginWithEmail(
    email,
    env,
    (await headers()).get("user-agent"),
  );
  const cookieStore = await cookies();
  cookieStore.set(SESSION_COOKIE_NAME, token, sessionCookieOptions(expiresAt));
  const callbackUrl = sanitizeCallbackUrl(formData.get("callbackUrl"));
  // はじめてログインしたユーザーには、ウェルカムモーダルを表示する（招待 URL から来たときはお礼だけ、
  // それ以外はそのあと、はじめてガイドへ進む）。
  // それ以外のログインでは、同じブラウザで前にログインしていたユーザーのガイドの Cookie を消す（OIDC のコールバックと同じ）
  const welcome = welcomeOnLogin(isNewUser, callbackUrl);
  if (welcome) {
    cookieStore.set(
      TOUR_COOKIE_NAME,
      encodeTourCookie(userId, welcome),
      tourCookieOptions(),
    );
  } else {
    cookieStore.delete(TOUR_COOKIE_NAME);
  }
  redirect(callbackUrl);
}

/**
 * セッションを DB から削除し、Cookie も消す。削除後は古い Cookie が残っても使えない。
 * Auth0 でログインする環境では、Auth0 のセッションも終わらせてから `/login` に戻る（`pathAfterLogout`）
 */
export async function logoutAction(): Promise<void> {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  if (token) {
    await deleteSession(token);
  }
  cookieStore.delete(SESSION_COOKIE_NAME);
  cookieStore.delete(TOUR_COOKIE_NAME);
  redirect(await pathAfterLogout());
}

/**
 * ログイン中のユーザーのセッションをすべて削除し（この端末以外も含めてログアウトする）、
 * この端末の Cookie も消す。Server Action はどのパスからでも呼べるため、
 * Cookie のセッションが有効なことを `requireUser` で確かめてから削除する
 */
export async function logoutAllDevicesAction(): Promise<void> {
  const user = await requireUser();
  await deleteUserSessions(user.id);
  const cookieStore = await cookies();
  cookieStore.delete(SESSION_COOKIE_NAME);
  cookieStore.delete(TOUR_COOKIE_NAME);
  redirect(await pathAfterLogout());
}

/**
 * ログイン中のユーザーのセッションを 1 つ削除する（端末一覧から指定した端末をログアウトする）。
 * 別のユーザーのセッションは削除できない。この端末のセッションを指定したときは、
 * Cookie も消してログインページへ移る
 */
export async function logoutSessionAction(sessionId: string): Promise<void> {
  const user = await requireUser();
  const cookieStore = await cookies();
  const { isCurrent } = await deleteUserSession(
    user.id,
    sessionId,
    cookieStore.get(SESSION_COOKIE_NAME)?.value,
  );
  if (isCurrent) {
    cookieStore.delete(SESSION_COOKIE_NAME);
    cookieStore.delete(TOUR_COOKIE_NAME);
    redirect(await pathAfterLogout());
  }
  revalidatePath("/settings/account");
}
