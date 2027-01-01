/*
 * スマホアプリのログイン（#965）。端末のブラウザで Auth0 にログインし、1 回だけ使える短命のコードを
 * アプリの戻り先に渡して、アプリがトークンと交換する。セッショントークンの期限が切れたら、一緒に受け取った
 * リフレッシュトークンと交換して作り直す（#1220）。
 *
 * アプリの側でネイティブアプリ向けの OAuth のライブラリ（AppAuth など）を使えるよう、引数・応答の名前は
 * OAuth 2.0 の認可コードフロー（RFC 6749）と PKCE（RFC 7636）に合わせる。
 */

/** アプリが端末のブラウザで開くパス */
export const APP_LOGIN_PATH = "/login/app";

/** アプリがコード・リフレッシュトークンを、新しいトークンと交換するパス */
export const APP_LOGIN_TOKEN_PATH = "/api/app/login/token";

/**
 * コードを渡してよい戻り先。アプリの URL スキームは、ほかのアプリと重ならないよう、ドメインを逆にした形にする
 * （RFC 8252 の 7.1）。完全に一致するものだけを許可する。
 *
 * ほかのアプリも同じスキームを名乗れるため、コードを横取りされても使えないよう PKCE を必須にしている
 */
export const APP_LOGIN_REDIRECT_URIS: readonly string[] = [
  "app.canshi:/login/callback",
];

/** コードの有効期間。アプリは受け取ってすぐに交換する */
export const APP_LOGIN_CODE_MAX_AGE_SECONDS = 2 * 60;

/** アプリが渡す state の最大長。Cookie に入れて Auth0 との間を往復させるため、短くする */
export const MAX_APP_STATE_LENGTH = 256;

/** S256 の code_challenge（SHA-256 の 32 バイトを base64url にしたもの） */
const CODE_CHALLENGE_PATTERN = /^[A-Za-z0-9_-]{43}$/;

/** code_verifier（RFC 7636 の 4.1） */
const CODE_VERIFIER_PATTERN = /^[A-Za-z0-9._~-]{43,128}$/;

/** アプリが `/login/app` に付ける値。コードを渡すまで Cookie に入れて持つ */
export type AppLoginRequest = {
  redirectUri: string;
  codeChallenge: string;
  /** アプリが、自分が始めたログインの戻りかを確かめるための値。そのまま返す */
  state: string;
};

/** 値が揃い、戻り先が登録したものなら返す。Cookie から読み出した値も、これで確かめ直す */
export function toAppLoginRequest(value: {
  redirectUri?: unknown;
  codeChallenge?: unknown;
  state?: unknown;
}): AppLoginRequest | null {
  const { redirectUri, codeChallenge, state } = value;
  if (
    typeof redirectUri !== "string" ||
    !APP_LOGIN_REDIRECT_URIS.includes(redirectUri) ||
    typeof codeChallenge !== "string" ||
    !CODE_CHALLENGE_PATTERN.test(codeChallenge) ||
    typeof state !== "string" ||
    state === "" ||
    state.length > MAX_APP_STATE_LENGTH
  ) {
    return null;
  }
  return { redirectUri, codeChallenge, state };
}

/** `/login/app` のクエリを読む。PKCE は S256 だけを受け付ける（plain は横取りされると使えてしまう） */
export function parseAppLoginRequest(
  searchParams: URLSearchParams,
): AppLoginRequest | null {
  if (searchParams.get("code_challenge_method") !== "S256") {
    return null;
  }
  return toAppLoginRequest({
    redirectUri: searchParams.get("redirect_uri"),
    codeChallenge: searchParams.get("code_challenge"),
    state: searchParams.get("state"),
  });
}

/** アプリに返す結果。失敗の種類は RFC 6749 の 4.1.2.1 の名前にする */
export type AppLoginResult =
  { code: string } | { error: "access_denied" | "server_error" };

/** 結果と state を付けた、アプリの戻り先の URL */
export function appLoginRedirectUrl(
  { redirectUri, state }: Pick<AppLoginRequest, "redirectUri" | "state">,
  result: AppLoginResult,
): string {
  return `${redirectUri}?${new URLSearchParams({ ...result, state })}`;
}

/** コード・リフレッシュトークンを交換するときにアプリが送る値 */
export type AppLoginTokenRequest =
  | {
      grantType: "authorization_code";
      code: string;
      codeVerifier: string;
      redirectUri: string;
    }
  | { grantType: "refresh_token"; refreshToken: string };

/** 交換のリクエストの本文（`application/x-www-form-urlencoded`）を読む。値が揃っていなければ、失敗の種類を返す */
export function parseAppLoginTokenRequest(
  params: URLSearchParams,
):
  | { ok: true; request: AppLoginTokenRequest }
  | { ok: false; error: "unsupported_grant_type" | "invalid_request" } {
  const grantType = params.get("grant_type");
  if (grantType === "refresh_token") {
    const refreshToken = params.get("refresh_token");
    return refreshToken
      ? { ok: true, request: { grantType, refreshToken } }
      : { ok: false, error: "invalid_request" };
  }
  if (grantType !== "authorization_code") {
    return { ok: false, error: "unsupported_grant_type" };
  }
  const code = params.get("code");
  const codeVerifier = params.get("code_verifier");
  const redirectUri = params.get("redirect_uri");
  if (
    !code ||
    !redirectUri ||
    !codeVerifier ||
    !CODE_VERIFIER_PATTERN.test(codeVerifier)
  ) {
    return { ok: false, error: "invalid_request" };
  }
  return { ok: true, request: { grantType, code, codeVerifier, redirectUri } };
}
