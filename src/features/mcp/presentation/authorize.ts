import {
  AuthorizationError,
  type AuthRequest,
  CimdFetchError,
  type OAuthHelpers,
} from "@cloudflare/workers-oauth-provider";
import { withCallbackUrl } from "@/features/auth/domain/callbackUrl";
import { SESSION_COOKIE_NAME } from "@/features/auth/domain/sessionToken";
import { getSessionUser } from "@/features/auth/infrastructure/sessions";
import { PERMISSIONS_FIELD_NAME } from "@/features/external-access/domain/permissionRules";
import type { McpProps } from "../domain/props";
import {
  getMcpPermissionTree,
  saveMcpPermissionsFromForm,
} from "../infrastructure/permissions";
import type { McpConsent } from "./consent";
import {
  OAUTH_AUTHORIZE_PATH,
  OAUTH_CONSENT_PATH,
  OAUTH_REGISTER_PATH,
  OAUTH_TOKEN_PATH,
} from "./paths";

export {
  MCP_API_ROUTE,
  OAUTH_AUTHORIZE_PATH,
  OAUTH_REGISTER_PATH,
  OAUTH_TOKEN_PATH,
} from "./paths";

/**
 * `env.OAUTH_PROVIDER` は `OAuthProvider` が `defaultHandler` を呼ぶ前に注入する値で、
 * `wrangler.toml` には現れず `Env` の生成型にも含まれないため、ここでのみ型を補う
 */
type EnvWithOAuth = Env & { OAUTH_PROVIDER: OAuthHelpers };

/**
 * `OAuthProvider` の `defaultHandler`（MCP・OAuth のエンドポイント以外のリクエスト）を、
 * `/oauth/authorize` の処理を足して、次のハンドラー（`src/server/app.ts`）へ渡すようにする。
 *
 * - `GET /oauth/authorize`: 認可リクエストを検証し、同意画面を表示する。未ログインならログイン画面へ送る
 * - `GET /oauth/consent`: 同意画面が、検証済みの内容を読む
 * - `POST /oauth/authorize`: 同意画面のボタンの送信先。ログイン中のユーザーで、同意画面で
 *   選んだ読み取り・書き込みを許可する範囲を保存してから認可を完了する
 */
export function withMcpAuthorize(nextHandler: {
  fetch(
    request: Request,
    env: Env,
    ctx: ExecutionContext,
  ): Response | Promise<Response>;
}): ExportedHandler<Env> {
  return {
    async fetch(request, rawEnv, ctx) {
      const env = rawEnv as EnvWithOAuth;
      const url = new URL(request.url);

      if (url.pathname === OAUTH_AUTHORIZE_PATH) {
        if (request.method === "GET") {
          return handleAuthorizeGet(request, env);
        }
        if (request.method === "POST") {
          return handleAuthorizePost(request, env);
        }
      }
      if (url.pathname === OAUTH_CONSENT_PATH && request.method === "GET") {
        return handleConsentGet(request, env);
      }
      if (url.pathname === "/.well-known/openid-configuration") {
        return openIdConfiguration(url);
      }
      // OAuth クライアントは `/.well-known/oauth-authorization-server/mcp` のように
      // 複数の場所を順に試して設定を探す（ChatGPT もこのパスを要求する）。画面の
      // HTML を返すと、クライアントは設定が壊れているとみなして次の場所を試さずに失敗するため、`OAuthProvider` が処理しない `/.well-known/` 配下は
      // 404 にして、次の場所を試してもらう
      if (url.pathname.startsWith("/.well-known/")) {
        return new Response("Not Found", { status: 404 });
      }
      return nextHandler.fetch(request, env, ctx);
    },
  };
}

/**
 * `parseAuthRequest()` を呼び、`AuthorizationError` は `workers-oauth-provider` の
 * README のパターンに従って処理する。クライアントへ戻してよい場合（ライブラリが戻り先を
 * 確かめ、`redirectTo` を付けた場合）だけエラーを付けて戻し、それ以外は 400 にする。
 * CIMD（クライアントの情報を置いた URL）を取得できなかった場合も 400 にする。
 * エラー用の `Response` を返した場合は呼び出し元がそのまま返す
 */
async function parseAuthorizeRequest(
  request: Request,
  helpers: OAuthHelpers,
): Promise<AuthRequest | Response> {
  try {
    return await helpers.parseAuthRequest(request);
  } catch (error) {
    if (error instanceof CimdFetchError) {
      return new Response("Invalid client metadata document", {
        status: 400,
      });
    }
    if (!(error instanceof AuthorizationError)) {
      throw error;
    }
    if (!error.redirectTo) {
      return new Response(error.description, { status: 400 });
    }
    return Response.redirect(error.redirectTo, 302);
  }
}

async function handleAuthorizeGet(
  request: Request,
  env: EnvWithOAuth,
): Promise<Response> {
  const authRequest = await parseAuthorizeRequest(request, env.OAUTH_PROVIDER);
  if (authRequest instanceof Response) {
    return authRequest;
  }
  if (!(await getCookieUser(request, env))) {
    return redirectToLogin(request);
  }

  // 画面の HTML は、どの URL でも同じもの（`react-router.config.ts`）
  const page = await env.ASSETS.fetch(new URL("/", request.url));
  const response = new Response(page.body, page);
  // 同意ボタンを別サイトに埋め込んで押させる（クリックジャッキング）のを防ぐ
  response.headers.set("X-Frame-Options", "DENY");
  response.headers.set("Content-Security-Policy", "frame-ancestors 'none'");
  // 認可リクエストの URL（state など）を外部の遷移先へ送らない。`no-referrer` にすると
  // 同意ボタンの POST に `Origin: null` が付き、下の Origin の確認で拒否してしまう
  response.headers.set("Referrer-Policy", "same-origin");
  // ログインとリクエストを確かめた結果なので、ブラウザに残さない
  response.headers.set("Cache-Control", "private, no-store");
  return response;
}

/**
 * 同意画面に表示する内容を返す。画面を開いたとき（`handleAuthorizeGet`）とは別のリクエストなので、
 * クエリの検証もログインの確認も、もう一度行う
 */
async function handleConsentGet(
  request: Request,
  env: EnvWithOAuth,
): Promise<Response> {
  const user = await getCookieUser(request, env);
  if (!user) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }
  const authRequest = await parseAuthorizeRequest(request, env.OAUTH_PROVIDER);
  if (authRequest instanceof Response) {
    return Response.json({ error: "Bad Request" }, { status: 400 });
  }
  const [client, permissionTree] = await Promise.all([
    env.OAUTH_PROVIDER.lookupClient(authRequest.clientId),
    getMcpPermissionTree(user.id, authRequest.clientId, env.DB),
  ]);
  return Response.json({
    clientName: client?.clientName || null,
    redirectUri: authRequest.redirectUri,
    userName: user.name,
    permissionTree,
  } satisfies McpConsent);
}

async function handleAuthorizePost(
  request: Request,
  env: EnvWithOAuth,
): Promise<Response> {
  const helpers = env.OAUTH_PROVIDER;

  // 別サイトのフォームから送らせて同意させる（CSRF）のを防ぐ。セッションの Cookie も
  // SameSite=Lax のため別サイトからの POST には付かないが、念のため Origin も確かめる
  if (request.headers.get("Origin") !== new URL(request.url).origin) {
    return new Response("Forbidden", { status: 403 });
  }

  const user = await getCookieUser(request, env);
  if (!user) {
    return redirectToLogin(request);
  }

  // フォームには認可リクエストの内容を載せず、同意画面の URL のクエリ（GET と同じもの）を
  // もう一度検証する。フォームの値を信用すると、認可コードを渡す先を書き換えられてしまう
  const authRequest = await parseAuthorizeRequest(request, helpers);
  if (authRequest instanceof Response) {
    return authRequest;
  }

  const formData = await request.formData();
  if (formData.get("decision") !== "approve") {
    return Response.redirect(accessDeniedUrl(authRequest), 303);
  }

  // 読み取り・書き込みを許可する範囲はトークンには持たせず、接続（クライアント）ごとに保存して、
  // ツールが呼ばれるたびに読む（`../infrastructure/permissions.ts`）。範囲の項目が無いフォーム
  // （範囲の選択を追加する前に開いた同意画面）からの送信では、今の範囲のままにする
  if (
    formData.has(PERMISSIONS_FIELD_NAME) &&
    !(await saveMcpPermissionsFromForm(
      user.id,
      authRequest.clientId,
      formData,
      env.DB,
    ))
  ) {
    return new Response(
      "許可する範囲が正しくありません。接続するアプリから、もう一度やり直してください。",
      { status: 400, headers: { "Content-Type": "text/plain; charset=utf-8" } },
    );
  }

  // クライアントの名前は grant にも残し、設定の「AIとの接続」に表示する。CIMD のクライアントは
  // 登録の情報（`client:{clientId}`）を保存しないため、ここで残さないと名前がわからない
  // （`../infrastructure/connections.ts`）
  const client = await helpers.lookupClient(authRequest.clientId);
  const props: McpProps = { userId: user.id };
  const { redirectTo } = await helpers.completeAuthorization({
    request: authRequest,
    userId: user.id,
    metadata: { clientName: client?.clientName ?? null },
    scope: authRequest.scope,
    props,
  });
  return Response.redirect(redirectTo, 303);
}

/** 同意画面で「許可しない」を押したときの戻り先（RFC 6749 の `access_denied`） */
function accessDeniedUrl(authRequest: AuthRequest) {
  const redirect = new URL(authRequest.redirectUri);
  redirect.searchParams.set("error", "access_denied");
  if (authRequest.state) redirect.searchParams.set("state", authRequest.state);
  if (authRequest.issuer) redirect.searchParams.set("iss", authRequest.issuer);
  return redirect.toString();
}

/** ブラウザでログイン中のユーザー */
async function getCookieUser(request: Request, env: Env) {
  const token = getCookie(request, SESSION_COOKIE_NAME);
  return token ? getSessionUser(token, env.DB) : null;
}

/** ログイン画面へ送り、ログインした後に同意画面へ戻す */
function redirectToLogin(request: Request) {
  const { origin, pathname, search } = new URL(request.url);
  return Response.redirect(
    new URL(withCallbackUrl("/login", `${pathname}${search}`), origin).href,
    303,
  );
}

function getCookie(request: Request, name: string) {
  for (const part of (request.headers.get("Cookie") ?? "").split(";")) {
    const index = part.indexOf("=");
    if (index !== -1 && part.slice(0, index).trim() === name) {
      return part.slice(index + 1).trim();
    }
  }
  return null;
}

/**
 * MCP 仕様（RFC 8414 = `/.well-known/oauth-authorization-server` のみを要求）には
 * 無い経路だが、OAuth クライアント実装によっては OIDC discovery を汎用的な
 * フォールバックとして試すことがあるため、`OAuthProvider` の設定と同じ
 * エンドポイントをここでも返す
 */
function openIdConfiguration(url: URL) {
  return Response.json({
    issuer: url.origin,
    authorization_endpoint: `${url.origin}${OAUTH_AUTHORIZE_PATH}`,
    token_endpoint: `${url.origin}${OAUTH_TOKEN_PATH}`,
    registration_endpoint: `${url.origin}${OAUTH_REGISTER_PATH}`,
    response_types_supported: ["code"],
    response_modes_supported: ["query"],
    grant_types_supported: ["authorization_code", "refresh_token"],
    token_endpoint_auth_methods_supported: [
      "client_secret_basic",
      "client_secret_post",
      "none",
      "private_key_jwt",
    ],
    token_endpoint_auth_signing_alg_values_supported: ["RS256", "ES256"],
    revocation_endpoint: `${url.origin}${OAUTH_TOKEN_PATH}`,
    code_challenge_methods_supported: ["S256"],
    authorization_response_iss_parameter_supported: true,
    client_id_metadata_document_supported: true,
  });
}
