import type { Context } from "hono";
import { deleteCookie, getCookie, setCookie } from "hono/cookie";
import {
  exchangeAppLoginToken,
  issueAppLoginCode,
} from "@/application/auth/appLogin";
import { loginWithEmail } from "@/application/auth/login";
import {
  APP_LOGIN_PATH,
  APP_LOGIN_TOKEN_PATH,
  type AppLoginRequest,
  type AppLoginResult,
  appLoginRedirectUrl,
  parseAppLoginRequest,
  parseAppLoginTokenRequest,
} from "@/domain/auth/appLogin";
import { MINIMUM_APP_VERSIONS } from "@/domain/auth/appVersion";
import {
  sanitizeCallbackUrl,
  withCallbackUrl,
} from "@/domain/auth/callbackUrl";
import { LOGIN_ERROR, type LoginErrorCode } from "@/domain/auth/loginError";
import {
  DEVELOPMENT_LOGIN_PATH,
  LOGIN_OPTIONS_PATH,
  type LoginOptions,
} from "@/domain/auth/loginOptions";
import { welcomeOnLogin } from "@/domain/tour/tour";
import {
  encodeTourCookie,
  TOUR_COOKIE_NAME,
  TOUR_COOKIE_OPTIONS,
} from "@/domain/tour/tourCookie";
import { createAppLoginCode } from "@/infrastructure/auth/appLoginCodes";
import {
  isDevelopmentLoginEnabled,
  isDevPagesEnabled,
} from "@/infrastructure/auth/developmentLogin";
import {
  APP_OIDC_STATE_COOKIE_NAME,
  buildAuthorizationUrl,
  createOidcLoginState,
  decodeOidcLoginState,
  encodeOidcLoginState,
  exchangeAuthorizationCode,
  getOidcDiscoveryDocument,
  OIDC_CALLBACK_PATH,
  OIDC_STATE_COOKIE_NAME,
  OIDC_STATE_MAX_AGE_SECONDS,
  type OidcLoginState,
  oidcStateCookieName,
  requireOidcConfig,
  UnverifiedEmailError,
  verifyIdToken,
} from "@/infrastructure/auth/oidc";
import { isCrossSiteRequest } from "@/presentation/graphql/requestGuard";
import type { ServerApp, ServerEnv } from "@/server/types";
import { type LogDetail, logError } from "@/shared/logError";
import { respondWithSession } from "./requestSession";
import { sessionSetCookies } from "./sessionCookies";

type AuthContext = Context<ServerEnv>;

const originOf = (c: AuthContext) => new URL(c.req.url).origin;

/**
 * state・nonce・PKCE の値を Cookie に保存し、Auth0 の認可エンドポイント（メールに届くコードでの
 * ログイン・新規登録の画面）へリダイレクトする。Auth0 でログインすると `/login/callback` に戻る
 */
async function redirectToAuth0(c: AuthContext, loginState: OidcLoginState) {
  const config = requireOidcConfig(c.env);
  const discovery = await getOidcDiscoveryDocument(config.discoveryUrl);
  const authorizationUrl = await buildAuthorizationUrl({
    authorizationEndpoint: discovery.authorization_endpoint,
    clientId: config.clientId,
    redirectUri: new URL(OIDC_CALLBACK_PATH, originOf(c)).href,
    loginState,
  });
  setCookie(
    c,
    oidcStateCookieName(loginState),
    encodeOidcLoginState(loginState),
    {
      httpOnly: true,
      // Auth0 からの戻り（別サイトからのトップレベルの GET）でも Cookie を送るため Lax にする
      sameSite: "lax",
      secure: process.env.NODE_ENV !== "development",
      path: OIDC_CALLBACK_PATH,
      maxAge: OIDC_STATE_MAX_AGE_SECONDS,
    },
  );
  return c.redirect(String(authorizationUrl), 307);
}

/** スマホアプリの戻り先（URL スキーム）へリダイレクトする */
function redirectToApp(
  c: AuthContext,
  app: AppLoginRequest,
  result: AppLoginResult,
) {
  return c.redirect(appLoginRedirectUrl(app, result), 302);
}

/**
 * スマホアプリが端末のブラウザで開く、ログインの入り口。Auth0 でログインすると `/login/callback` が、
 * アプリの戻り先に 1 回限りのコードを渡す。引数は `src/domain/auth/appLogin.ts` を参照
 */
async function startAppLogin(c: AuthContext) {
  const { pathname, search, searchParams, origin } = new URL(c.req.url);
  const app = parseAppLoginRequest(searchParams);
  if (!app) {
    // 戻り先が登録したものか分からないため、アプリには戻さずにここで断る
    return c.text(
      "ログインを始められませんでした。アプリを最新の版にしてから、もう一度お試しください",
      400,
    );
  }
  // 開発用のログインの環境（開発サーバー・Worker Previews）では Auth0 を通せないため、
  // Web の開発用のログインを済ませたユーザーでコードを渡す
  if (isDevelopmentLoginEnabled(c.env)) {
    return respondWithSession(c.req.raw, c.env.DB, async (session) =>
      session
        ? redirectToApp(c, app, {
            code: await createAppLoginCode(session.user.id, app, c.env.DB),
          })
        : c.redirect(
            new URL(withCallbackUrl("/login", `${pathname}${search}`), origin)
              .href,
            307,
          ),
    );
  }
  return redirectToAuth0(c, createOidcLoginState("", app));
}

/**
 * Auth0 でログインしたあとの戻り先。認可コードを ID トークンに交換してメールアドレスを確かめ、
 * そのメールアドレスのユーザー（いなければ新しく作る）のセッションを作る。失敗したときは `/login` に戻し、
 * エラーを表示する。
 *
 * スマホアプリのログイン（`/login/app` から始めたもの）では、このブラウザにはセッションを作らず、
 * アプリの戻り先に 1 回限りのコードを渡す
 */
async function finishLogin(c: AuthContext) {
  const { searchParams, origin } = new URL(c.req.url);
  const readState = (cookieName: string) =>
    decodeOidcLoginState(getCookie(c, cookieName));
  // アプリへ移るのは、アプリから始めたログインの戻りだと state で確かめられたときだけにする
  const appState = readState(APP_OIDC_STATE_COOKIE_NAME);
  const loginState =
    appState?.app && appState.state === searchParams.get("state")
      ? appState
      : readState(OIDC_STATE_COOKIE_NAME);
  // 1 回のログインにしか使わない
  deleteCookie(c, oidcStateCookieName({ app: loginState?.app ?? null }), {
    path: OIDC_CALLBACK_PATH,
  });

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
      return redirectToApp(c, loginState.app, {
        error: isDenied ? "access_denied" : "server_error",
      });
    }
    const url = new URL("/login", origin);
    url.searchParams.set("error", loginError);
    if (loginState) {
      url.searchParams.set("callbackUrl", loginState.callbackUrl);
    }
    return c.redirect(url.href, 307);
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
    const config = requireOidcConfig(c.env);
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
    return redirectToApp(c, loginState.app, {
      code: await issueAppLoginCode(email, loginState.app, c.env.DB),
    });
  }

  await startSession(c, email, loginState.callbackUrl);
  return c.redirect(new URL(loginState.callbackUrl, origin).href, 307);
}

/** 確かめたメールアドレスでログインし、セッションとガイドの Cookie を付ける */
async function startSession(
  c: AuthContext,
  email: string,
  callbackUrl: string,
) {
  const { tokens, userId, isNewUser } = await loginWithEmail(
    email,
    c.req.header("User-Agent") ?? null,
    c.env.DB,
  );
  for (const cookie of sessionSetCookies(tokens, c.req.url)) {
    c.header("Set-Cookie", cookie, { append: true });
  }
  // はじめてログインしたユーザーには、ウェルカムモーダルを表示する（招待 URL から来たときはお礼だけ、
  // それ以外はそのあと、はじめてガイドへ進む）。
  // それ以外のログインでは、同じブラウザで前にログインしていたユーザーのガイドの Cookie を消す
  const welcome = welcomeOnLogin(isNewUser, callbackUrl);
  if (welcome) {
    setCookie(
      c,
      TOUR_COOKIE_NAME,
      encodeTourCookie(userId, welcome),
      TOUR_COOKIE_OPTIONS,
    );
  } else {
    deleteCookie(c, TOUR_COOKIE_NAME, { path: TOUR_COOKIE_OPTIONS.path });
  }
}

/**
 * 開発環境（開発サーバー・`wrangler dev`）と、`DANGEROUSLY_ENABLE_DEVELOPMENT_LOGIN` を有効にした Worker Previews だけで使えるログイン。
 * Auth0 を通さず、入力したメールアドレスでログインする（e2e・VRT もこれを使う）。本番では
 * `isDevelopmentLoginEnabled` が false になるため、常に 404 になる
 */
async function developmentLogin(c: AuthContext) {
  if (!isDevelopmentLoginEnabled(c.env)) {
    return c.text("Not Found", 404);
  }
  // 別のサイトのフォームから、そのサイトの選んだユーザーでログインさせない
  if (isCrossSiteRequest(c.req.raw)) {
    return c.text("このサイトからは操作できません", 403);
  }
  const form = await c.req.formData();
  const email = form.get("email");
  if (typeof email !== "string" || !email.includes("@")) {
    return c.text("メールアドレスを入力してください", 400);
  }
  const callbackUrl = sanitizeCallbackUrl(form.get("callbackUrl"));
  await startSession(c, email, callbackUrl);
  return c.redirect(callbackUrl, 303);
}

/**
 * スマホアプリが、ログインで受け取ったコードかリフレッシュトークンを、新しい 2 つのトークンと交換する。本文と応答は
 * OAuth 2.0 のトークンエンドポイントと同じ形（本文は `application/x-www-form-urlencoded`）。`access_token` は
 * GraphQL などに `Authorization: Bearer` で付ける。
 *
 * ログインの前に呼ぶため、送信元の IP アドレスごとに数える（`src/worker.ts` の `limitRequestByIp`）
 */
async function exchangeAppToken(c: AuthContext) {
  c.header("Cache-Control", "no-store");
  const parsed = parseAppLoginTokenRequest(
    new URLSearchParams(await c.req.text()),
  );
  if (!parsed.ok) {
    return c.json({ error: parsed.error }, 400);
  }
  const tokens = await exchangeAppLoginToken(
    parsed.request,
    c.req.header("User-Agent") ?? null,
    c.env.DB,
  );
  if (!tokens) {
    return c.json({ error: "invalid_grant" }, 400);
  }
  return c.json({
    access_token: tokens.token,
    token_type: "Bearer",
    expires_in: Math.floor((tokens.expiresAt.getTime() - Date.now()) / 1000),
    refresh_token: tokens.refreshToken,
  });
}

export function defineAuthRoutes(app: ServerApp) {
  // ログインの応答は Cookie・1 回限りのコードを含むため、どこにも残さない
  app.use("/login/*", async (c, next) => {
    c.header("Cache-Control", "private, no-store");
    await next();
  });
  // `/login` のログインボタンの送信先
  app.get("/login/start", (c) =>
    redirectToAuth0(c, createOidcLoginState(c.req.query("callbackUrl") ?? "")),
  );
  app.get(APP_LOGIN_PATH, startAppLogin);
  app.get(OIDC_CALLBACK_PATH, finishLogin);
  app.post(DEVELOPMENT_LOGIN_PATH, developmentLogin);
  // ログイン画面と開発用ページが、開いたときに読む。ログインしていなくても読めるため、ここに書いてよいのは公開してよいことだけ
  app.get(LOGIN_OPTIONS_PATH, (c) =>
    respondWithSession(c.req.raw, c.env.DB, (session) =>
      c.json({
        developmentLogin: isDevelopmentLoginEnabled(c.env),
        isLoggedIn: session !== null,
        devPages: isDevPagesEnabled(c.env),
      } satisfies LoginOptions),
    ),
  );
  app.post(APP_LOGIN_TOKEN_PATH, exchangeAppToken);

  // スマホアプリが、起動したときに読む、対応する最低の版。ログインする前にも使えるよう、ログインを求めない。
  // 公開したアプリが読み続けるため、応答の形を変えない（足すだけにする）
  app.get("/api/app/compatibility", (c) =>
    c.json({ minimumVersion: MINIMUM_APP_VERSIONS }, 200, {
      // 上げたときに早く伝わるよう、短くする
      "Cache-Control": "public, max-age=300",
    }),
  );
}
