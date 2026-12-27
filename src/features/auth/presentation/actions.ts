"use server";

import { getCloudflareContext } from "@opennextjs/cloudflare";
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
