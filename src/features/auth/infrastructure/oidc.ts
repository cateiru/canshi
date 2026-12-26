import { createRemoteJWKSet, type JWTVerifyGetKey, jwtVerify } from "jose";
import { type AppLoginRequest, toAppLoginRequest } from "../domain/appLogin";
import { sanitizeCallbackUrl } from "../domain/callbackUrl";

/**
 * Auth0 でログインするための処理（認可コードフロー + PKCE）。
 * issuer・各エンドポイント・JWKS は、テナントのドメインの discovery ドキュメントから導出する
 */

/** OIDC で要求するスコープ。個人情報をできるだけ持たないため、メールアドレスだけにする */
export const OIDC_SCOPE = "openid email";

/** `/login/start` から `/login/callback` までの間、state・PKCE の値を保存する Cookie */
export const OIDC_STATE_COOKIE_NAME = "canshi-oidc-state";

/**
 * スマホアプリのログイン（`/login/app`）で使う、同じ役割の Cookie。同じブラウザで Web のログインと
 * 並べて始めても互いに上書きしないよう、名前を分ける
 */
export const APP_OIDC_STATE_COOKIE_NAME = "canshi-app-oidc-state";

/** state の Cookie の有効期間。Auth0 でのログイン（新規登録・メールの確認を含む）に時間がかかっても間に合うようにする */
export const OIDC_STATE_MAX_AGE_SECONDS = 10 * 60;

/** Auth0 からの戻り先。`/login` 配下にして、middleware のログイン確認の対象外にする */
export const OIDC_CALLBACK_PATH = "/login/callback";

export type OidcConfig = {
  /** Auth0 のテナントのドメイン（`<テナント>.<地域>.auth0.com` など） */
  domain: string;
  discoveryUrl: string;
  clientId: string;
  clientSecret: string;
};

type OidcEnv = Pick<
  CloudflareEnv,
  "AUTH0_DOMAIN" | "AUTH0_CLIENT_ID" | "AUTH0_CLIENT_SECRET"
>;

/**
 * Auth0 のテナントのドメイン（`<テナント>.<地域>.auth0.com` やカスタムドメイン）から、
 * discovery ドキュメントの URL を作る。スキームやパスを含む値は設定の誤りとしてエラーにする
 */
export function auth0DiscoveryUrl(domain: string) {
  const url = new URL(`https://${domain}`);
  if (url.host !== domain.toLowerCase() || url.port !== "") {
    throw new Error(
      `AUTH0_DOMAIN にはドメインだけを設定してください（スキーム・パスは付けない）: ${domain}`,
    );
  }
  return new URL("/.well-known/openid-configuration", url).href;
}

/** OIDC の設定。どれか 1 つでも未設定なら null */
export function getOidcConfig(env: OidcEnv): OidcConfig | null {
  const {
    AUTH0_DOMAIN: domain,
    AUTH0_CLIENT_ID: clientId,
    AUTH0_CLIENT_SECRET: clientSecret,
  } = env;
  if (!domain || !clientId || !clientSecret) {
    return null;
  }
  return {
    domain,
    discoveryUrl: auth0DiscoveryUrl(domain),
    clientId,
    clientSecret,
  };
}

/** OIDC の設定を返す。未設定ならエラーにする（設定漏れのままログインできる状態にしない） */
export function requireOidcConfig(env: OidcEnv): OidcConfig {
  const config = getOidcConfig(env);
  if (!config) {
    throw new Error(
      "ログインの設定（AUTH0_DOMAIN・AUTH0_CLIENT_ID・AUTH0_CLIENT_SECRET）がありません",
    );
  }
  return config;
}

export type OidcDiscoveryDocument = {
  issuer: string;
  authorization_endpoint: string;
  token_endpoint: string;
  jwks_uri: string;
};

const REQUIRED_DISCOVERY_FIELDS = [
  "issuer",
  "authorization_endpoint",
  "token_endpoint",
  "jwks_uri",
] as const;

// Worker のアイソレートが再利用される間は、同じ discovery URL への fetch を一度だけにする。
// テナントのエンドポイントは変わらないため、TTL は設けない
const discoveryCache = new Map<string, Promise<OidcDiscoveryDocument>>();

/** OIDC discovery ドキュメント（`.../.well-known/openid-configuration`）を取得する */
export function getOidcDiscoveryDocument(
  discoveryUrl: string,
): Promise<OidcDiscoveryDocument> {
  let cached = discoveryCache.get(discoveryUrl);
  if (!cached) {
    cached = fetchOidcDiscoveryDocument(discoveryUrl).catch((error) => {
      discoveryCache.delete(discoveryUrl);
      throw error;
    });
    discoveryCache.set(discoveryUrl, cached);
  }
  return cached;
}

async function fetchOidcDiscoveryDocument(
  discoveryUrl: string,
): Promise<OidcDiscoveryDocument> {
  const response = await fetch(discoveryUrl);
  if (!response.ok) {
    throw new Error(
      `OIDC discovery document の取得に失敗しました (${response.status})`,
    );
  }
  const body = (await response.json()) as Record<string, unknown>;
  for (const field of REQUIRED_DISCOVERY_FIELDS) {
    if (typeof body[field] !== "string") {
      throw new Error(`OIDC discovery document に ${field} がありません`);
    }
  }
  return body as unknown as OidcDiscoveryDocument;
}

const jwksCache = new Map<string, JWTVerifyGetKey>();

function getRemoteJwks(jwksUri: string): JWTVerifyGetKey {
  let jwks = jwksCache.get(jwksUri);
  if (!jwks) {
    jwks = createRemoteJWKSet(new URL(jwksUri));
    jwksCache.set(jwksUri, jwks);
  }
  return jwks;
}

/** `/login/start`・`/login/app` から `/login/callback` まで Cookie に保存する値 */
export type OidcLoginState = {
  state: string;
  nonce: string;
  codeVerifier: string;
  /** ログイン後に戻るアプリ内のパス（`sanitizeCallbackUrl` 済み）。スマホアプリのログインでは使わない */
  callbackUrl: string;
  /** スマホアプリのログインのとき、コードを渡すアプリの値。Web のログインでは null */
  app: AppLoginRequest | null;
};

function base64UrlEncode(bytes: Uint8Array): string {
  return btoa(String.fromCharCode(...bytes))
    .replaceAll("+", "-")
    .replaceAll("/", "_")
    .replace(/=+$/, "");
}

function randomBase64Url(): string {
  return base64UrlEncode(crypto.getRandomValues(new Uint8Array(32)));
}

/** PKCE の code_verifier から code_challenge（S256）を作る */
export async function createCodeChallenge(codeVerifier: string) {
  const digest = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(codeVerifier),
  );
  return base64UrlEncode(new Uint8Array(digest));
}

/** ログインを始めるときに、state・nonce・PKCE の code_verifier を作る */
export function createOidcLoginState(
  callbackUrl: string,
  app: AppLoginRequest | null = null,
): OidcLoginState {
  return {
    state: randomBase64Url(),
    nonce: randomBase64Url(),
    codeVerifier: randomBase64Url(),
    callbackUrl: sanitizeCallbackUrl(callbackUrl),
    app,
  };
}

/** Web とスマホアプリのどちらから始めたログインかに合わせた、Cookie の名前 */
export function oidcStateCookieName({ app }: Pick<OidcLoginState, "app">) {
  return app ? APP_OIDC_STATE_COOKIE_NAME : OIDC_STATE_COOKIE_NAME;
}

export function encodeOidcLoginState(loginState: OidcLoginState): string {
  return base64UrlEncode(new TextEncoder().encode(JSON.stringify(loginState)));
}

/** Cookie の値を読み取る。形式が正しくなければ null */
export function decodeOidcLoginState(
  value: string | undefined,
): OidcLoginState | null {
  if (!value) {
    return null;
  }
  try {
    const json = atob(value.replaceAll("-", "+").replaceAll("_", "/"));
    const bytes = Uint8Array.from(json, (char) => char.charCodeAt(0));
    const parsed: unknown = JSON.parse(new TextDecoder().decode(bytes));
    if (
      typeof parsed !== "object" ||
      parsed === null ||
      !("state" in parsed && typeof parsed.state === "string") ||
      !("nonce" in parsed && typeof parsed.nonce === "string") ||
      !("codeVerifier" in parsed && typeof parsed.codeVerifier === "string") ||
      !("callbackUrl" in parsed && typeof parsed.callbackUrl === "string")
    ) {
      return null;
    }
    // Cookie の値は改ざんされうるため、戻り先は読み出すときにも検証し直す
    const callbackUrl = sanitizeCallbackUrl(parsed.callbackUrl);
    let app: AppLoginRequest | null = null;
    if ("app" in parsed && parsed.app != null) {
      app = toAppLoginRequest(parsed.app);
      if (!app) {
        return null;
      }
    }
    return {
      state: parsed.state,
      nonce: parsed.nonce,
      codeVerifier: parsed.codeVerifier,
      callbackUrl,
      app,
    };
  } catch {
    return null;
  }
}

/**
 * ログインに使う Auth0 の接続（メールに届くコードでログインする、パスワードレスの email 接続）の名前。
 * ログインと新規登録は、どちらもこの接続の同じ画面で行う。Auth0 の設定は docs/deploy.md の
 * 「ログイン（Auth0）」節を参照
 */
export const AUTH0_CONNECTION = "email";

/** Auth0 の認可エンドポイントへの URL を組み立てる */
export async function buildAuthorizationUrl(params: {
  authorizationEndpoint: string;
  clientId: string;
  redirectUri: string;
  loginState: OidcLoginState;
}) {
  const url = new URL(params.authorizationEndpoint);
  url.searchParams.set("client_id", params.clientId);
  url.searchParams.set("redirect_uri", params.redirectUri);
  url.searchParams.set("response_type", "code");
  url.searchParams.set("scope", OIDC_SCOPE);
  url.searchParams.set("state", params.loginState.state);
  url.searchParams.set("nonce", params.loginState.nonce);
  url.searchParams.set(
    "code_challenge",
    await createCodeChallenge(params.loginState.codeVerifier),
  );
  url.searchParams.set("code_challenge_method", "S256");
  // 接続を指定して、Auth0 の接続を選ぶ画面を出さずにメールのコードの画面を直接開く
  url.searchParams.set("connection", AUTH0_CONNECTION);
  if (params.loginState.app) {
    // Auth0 のセッションが残っていても、毎回メールのコードを入れてもらう。省くと、同じ URL スキームを
    // 名乗る別のアプリが、利用者の操作なしにログインを終えられてしまう（RFC 8252 の 8.6）
    url.searchParams.set("prompt", "login");
  }
  return url;
}

/** トークンエンドポイントで認可コードを ID トークンに交換する */
export async function exchangeAuthorizationCode(params: {
  tokenEndpoint: string;
  clientId: string;
  clientSecret: string;
  code: string;
  redirectUri: string;
  codeVerifier: string;
}): Promise<string> {
  const response = await fetch(params.tokenEndpoint, {
    method: "POST",
    headers: {
      "Content-Type": "application/x-www-form-urlencoded",
      Accept: "application/json",
    },
    body: new URLSearchParams({
      grant_type: "authorization_code",
      client_id: params.clientId,
      client_secret: params.clientSecret,
      code: params.code,
      redirect_uri: params.redirectUri,
      code_verifier: params.codeVerifier,
    }),
  });
  if (!response.ok) {
    throw new Error(
      `認可コードをトークンに交換できませんでした (${response.status})`,
    );
  }
  const body = (await response.json()) as { id_token?: unknown };
  if (typeof body.id_token !== "string") {
    throw new Error("トークンのレスポンスに id_token がありません");
  }
  return body.id_token;
}

/**
 * ID トークンのメールアドレスが確認されていない（`email_verified` が true でない）ときのエラー。
 * 誰でも登録できるため、他人のメールアドレスで登録した人が、そのメールアドレスの CANSHI のユーザーとして
 * ログインできないようにする
 */
export class UnverifiedEmailError extends Error {
  constructor() {
    super(
      "ID トークンのメールアドレスが確認されていません（email_verified が true ではありません）",
    );
    this.name = "UnverifiedEmailError";
  }
}

/**
 * ID トークンの署名・issuer・audience・有効期限・nonce を検証し、確認済みのメールアドレスを返す。
 * メールアドレスが確認されていなければ `UnverifiedEmailError` を投げる
 *
 * @param jwks テストでは鍵を直接渡す。省略時は discovery の `jwks_uri` から取得する
 */
export async function verifyIdToken(
  idToken: string,
  params: {
    issuer: string;
    jwksUri: string;
    clientId: string;
    nonce: string;
    jwks?: JWTVerifyGetKey;
  },
): Promise<{ email: string }> {
  const { payload } = await jwtVerify(
    idToken,
    params.jwks ?? getRemoteJwks(params.jwksUri),
    {
      issuer: params.issuer,
      audience: params.clientId,
      // Auth0 のアプリケーションは RS256 で署名する（docs/deploy.md の「ログイン（Auth0）」節）
      algorithms: ["RS256"],
    },
  );
  if (payload.nonce !== params.nonce) {
    throw new Error("ID トークンの nonce が一致しません");
  }
  if (typeof payload.email !== "string" || !payload.email) {
    throw new Error("ID トークンに email クレームがありません");
  }
  // メールのコードでログインした Auth0 のユーザーは、コードを入れた時点で true になる。メールアドレスで
  // CANSHI のユーザーに結びつけるため、ほかの接続を足したときも確かめていないメールアドレスでは入れないようにする
  if (payload.email_verified !== true) {
    throw new UnverifiedEmailError();
  }
  return { email: payload.email };
}

/**
 * Auth0 のセッションを終わらせてから `returnTo` へ戻る URL（`/v2/logout`）。CANSHI からログアウトしても
 * Auth0 のセッションが残っていると、次に「ログイン・新規登録」を押したときに同じアカウントで
 * 自動的にログインしてしまい、別のアカウントに切り替えられないため、ログアウトのあとに開く。
 *
 * OIDC の `/oidc/logout` は ID トークン（`id_token_hint`）を渡さないと確認の画面を出すが、CANSHI は
 * ID トークンを保存しないため、`client_id` と `returnTo` で戻れる `/v2/logout` を使う。`returnTo` は
 * Auth0 のアプリケーションの Allowed Logout URLs に登録したものしか使えない
 */
export function buildAuth0LogoutUrl(params: {
  domain: string;
  clientId: string;
  returnTo: string;
}) {
  const url = new URL("/v2/logout", new URL(auth0DiscoveryUrl(params.domain)));
  url.searchParams.set("client_id", params.clientId);
  url.searchParams.set("returnTo", params.returnTo);
  return url;
}
