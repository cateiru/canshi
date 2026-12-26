import { getCloudflareContext } from "@opennextjs/cloudflare";
import { type NextRequest, NextResponse } from "next/server";
import { issueAppLoginCode } from "@/features/auth/application/appLogin";
import { loginWithEmail } from "@/features/auth/application/login";
import {
  LOGIN_ERROR,
  type LoginErrorCode,
} from "@/features/auth/domain/loginError";
import {
  SESSION_COOKIE_NAME,
  sessionCookieOptions,
} from "@/features/auth/domain/sessionToken";
import {
  APP_OIDC_STATE_COOKIE_NAME,
  decodeOidcLoginState,
  exchangeAuthorizationCode,
  getOidcDiscoveryDocument,
  OIDC_CALLBACK_PATH,
  OIDC_STATE_COOKIE_NAME,
  oidcStateCookieName,
  requireOidcConfig,
  UnverifiedEmailError,
  verifyIdToken,
} from "@/features/auth/infrastructure/oidc";
import { redirectToApp } from "@/features/auth/presentation/appLoginResponse";
import { type LogDetail, logError } from "@/features/shared/logError";
import {
  encodeTourCookie,
  TOUR_COOKIE_NAME,
  welcomeOnLogin,
} from "@/features/tour/domain/tour";
import { tourCookieOptions } from "@/features/tour/presentation/tourState";

export const dynamic = "force-dynamic";

/**
 * Auth0 でログインしたあとの戻り先。認可コードを ID トークンに交換して
 * メールアドレスを確かめ、そのメールアドレスのユーザー（いなければ新しく作る）の
 * セッションを作る。失敗したときは `/login` に戻し、エラーを表示する。
 *
 * スマホアプリのログイン（`/login/app` から始めたもの）では、このブラウザにはセッションを作らず、
 * アプリの戻り先に 1 回限りのコードを渡す
 */
export async function GET(request: NextRequest) {
  const { env } = getCloudflareContext();
  const { searchParams, origin } = request.nextUrl;
  const readState = (cookieName: string) =>
    decodeOidcLoginState(request.cookies.get(cookieName)?.value);
  // アプリへ移るのは、アプリから始めたログインの戻りだと state で確かめられたときだけにする
  const appState = readState(APP_OIDC_STATE_COOKIE_NAME);
  const loginState =
    appState?.app && appState.state === searchParams.get("state")
      ? appState
      : readState(OIDC_STATE_COOKIE_NAME);
  const withoutStateCookie = (response: NextResponse) => {
    // 1 回のログインにしか使わない
    response.cookies.delete({
      name: oidcStateCookieName({ app: loginState?.app ?? null }),
      path: OIDC_CALLBACK_PATH,
    });
    return response;
  };

  // `reason` は Mackerel にも送るため、決まった文言だけにする（外から受け取った値は `detail` に入れる）
  const failed = (
    reason: string,
    {
      error,
      detail,
      loginError = LOGIN_ERROR.failed,
      isDenied = false,
    }: {
      error?: unknown;
      detail?: LogDetail;
      loginError?: LoginErrorCode;
      /** サーバーの不具合ではなく、ログインを断られたか（アプリに返す失敗の種類を分ける） */
      isDenied?: boolean;
    } = {},
  ) => {
    logError(`ログインに失敗しました: ${reason}`, error, detail);
    if (loginState?.app) {
      return withoutStateCookie(
        redirectToApp(loginState.app, {
          error: isDenied ? "access_denied" : "server_error",
        }),
      );
    }
    const url = new URL("/login", origin);
    url.searchParams.set("error", loginError);
    if (loginState) {
      url.searchParams.set("callbackUrl", loginState.callbackUrl);
    }
    return withoutStateCookie(NextResponse.redirect(url));
  };

  if (!loginState) {
    return failed("state の Cookie がない、または期限切れです");
  }
  const auth0Error = searchParams.get("error");
  if (auth0Error) {
    return failed("Auth0 がエラーを返しました", {
      detail: { auth0Error },
      isDenied: auth0Error === "access_denied",
    });
  }
  const code = searchParams.get("code");
  if (!code || searchParams.get("state") !== loginState.state) {
    return failed("認可コードがない、または state が一致しません");
  }

  let email: string;
  try {
    const config = requireOidcConfig(env);
    const discovery = await getOidcDiscoveryDocument(config.discoveryUrl);
    const idToken = await exchangeAuthorizationCode({
      tokenEndpoint: discovery.token_endpoint,
      clientId: config.clientId,
      clientSecret: config.clientSecret,
      code,
      redirectUri: new URL(OIDC_CALLBACK_PATH, origin).href,
      codeVerifier: loginState.codeVerifier,
    });
    ({ email } = await verifyIdToken(idToken, {
      issuer: discovery.issuer,
      jwksUri: discovery.jwks_uri,
      clientId: config.clientId,
      nonce: loginState.nonce,
    }));
  } catch (error) {
    if (error instanceof UnverifiedEmailError) {
      return failed("メールアドレスが確認されていません", {
        loginError: LOGIN_ERROR.unverifiedEmail,
        isDenied: true,
      });
    }
    return failed("ID トークンを取得・検証できませんでした", { error });
  }

  if (loginState.app) {
    const { app } = loginState;
    return withoutStateCookie(
      redirectToApp(app, { code: await issueAppLoginCode(email, app, env) }),
    );
  }

  const { token, expiresAt, userId, isNewUser } = await loginWithEmail(
    email,
    env,
    request.headers.get("user-agent"),
  );
  const response = NextResponse.redirect(
    new URL(loginState.callbackUrl, origin),
  );
  response.cookies.set(
    SESSION_COOKIE_NAME,
    token,
    sessionCookieOptions(expiresAt),
  );
  // はじめてログインしたユーザーには、ウェルカムモーダルを表示する（招待 URL から来たときはお礼だけ、
  // それ以外はそのあと、はじめてガイドへ進む）。
  // それ以外のログインでは、同じブラウザで前にログインしていたユーザーのガイドの Cookie を消す
  const welcome = welcomeOnLogin(isNewUser, loginState.callbackUrl);
  if (welcome) {
    response.cookies.set(
      TOUR_COOKIE_NAME,
      encodeTourCookie(userId, welcome),
      tourCookieOptions(),
    );
  } else {
    response.cookies.delete(TOUR_COOKIE_NAME);
  }
  return withoutStateCookie(response);
}
