// @vitest-environment node
import { exportJWK, generateKeyPair, SignJWT } from "jose";
import { NextRequest } from "next/server";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { SESSION_COOKIE_NAME } from "@/features/auth/domain/sessionToken";
import {
  APP_OIDC_STATE_COOKIE_NAME,
  createCodeChallenge,
  OIDC_STATE_COOKIE_NAME,
} from "@/features/auth/infrastructure/oidc";
import { GET as startApp } from "../app/route";
import { GET as start } from "../start/route";
import { GET as callback } from "./route";

const ORIGIN = "https://canshi.example.com";
const USER_AGENT =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Mobile/15E148 Safari/604.1";
const CLIENT_ID = "auth0-client-id";
const AUTH0_DOMAIN = "canshi-test.jp.auth0.com";
const TENANT = `https://${AUTH0_DOMAIN}`;
const ISSUER = `${TENANT}/`;
const DISCOVERY_URL = `${TENANT}/.well-known/openid-configuration`;
const env = {
  AUTH0_DOMAIN,
  AUTH0_CLIENT_ID: CLIENT_ID,
  AUTH0_CLIENT_SECRET: "client-secret",
};

vi.mock("@opennextjs/cloudflare", () => ({
  getCloudflareContext: () => ({ env }),
}));

const loginWithEmail = vi.fn();
vi.mock("@/features/auth/application/login", () => ({
  loginWithEmail: (...args: unknown[]) => loginWithEmail(...args),
}));

const issueAppLoginCode = vi.fn();
vi.mock("@/features/auth/application/appLogin", () => ({
  issueAppLoginCode: (...args: unknown[]) => issueAppLoginCode(...args),
}));

const APP_REQUEST = {
  redirect_uri: "app.canshi:/login/callback",
  code_challenge: "E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM",
  code_challenge_method: "S256",
  state: "app-state",
};

let privateKey: CryptoKey;
let publicJwk: Record<string, unknown>;
/** トークンエンドポイントが返す ID トークンの中身（テストごとに変える） */
let idTokenClaims: Record<string, unknown>;
let tokenRequests: URLSearchParams[];

beforeAll(async () => {
  const keyPair = await generateKeyPair("RS256");
  privateKey = keyPair.privateKey;
  publicJwk = { ...(await exportJWK(keyPair.publicKey)), kid: "k1" };
});

beforeEach(() => {
  loginWithEmail.mockReset();
  loginWithEmail.mockResolvedValue({
    token: "session-token",
    expiresAt: new Date(Date.now() + 60_000),
  });
  issueAppLoginCode.mockReset();
  issueAppLoginCode.mockResolvedValue("app-code");
  tokenRequests = [];
  vi.spyOn(console, "error").mockImplementation(() => {});

  // Auth0 の discovery・トークン・JWKS の各エンドポイント
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = input instanceof Request ? input.url : String(input);
      if (url === DISCOVERY_URL) {
        return Response.json({
          issuer: ISSUER,
          authorization_endpoint: `${TENANT}/authorize`,
          token_endpoint: `${TENANT}/oauth/token`,
          jwks_uri: `${TENANT}/.well-known/jwks.json`,
        });
      }
      if (url === `${TENANT}/oauth/token`) {
        tokenRequests.push(new URLSearchParams(String(init?.body)));
        const idToken = await new SignJWT(idTokenClaims)
          .setProtectedHeader({ alg: "RS256", kid: "k1" })
          .setIssuer(ISSUER)
          .setAudience(CLIENT_ID)
          .setIssuedAt()
          .setExpirationTime("5m")
          .sign(privateKey);
        return Response.json({ id_token: idToken });
      }
      if (url === `${TENANT}/.well-known/jwks.json`) {
        return Response.json({ keys: [publicJwk] });
      }
      return new Response("not found", { status: 404 });
    }),
  );
});

/** `/login/start` を開き、Auth0 へのリダイレクト先と state の Cookie を返す */
async function startLogin(callbackUrl: string) {
  const query = new URLSearchParams({ callbackUrl });
  const response = await start(
    new NextRequest(`${ORIGIN}/login/start?${query}`),
  );
  expect(response.status).toBe(307);
  const authorizationUrl = new URL(response.headers.get("location") ?? "");
  const stateCookie = response.cookies.get(OIDC_STATE_COOKIE_NAME);
  return { authorizationUrl, stateCookie };
}

function callbackRequest(
  query: Record<string, string>,
  cookie?: string,
  cookieName = OIDC_STATE_COOKIE_NAME,
) {
  return new NextRequest(
    `${ORIGIN}/login/callback?${new URLSearchParams(query)}`,
    {
      headers: {
        "user-agent": USER_AGENT,
        ...(cookie ? { cookie: `${cookieName}=${cookie}` } : {}),
      },
    },
  );
}

describe("/login/start → /login/callback", () => {
  it("Auth0 でログインすると、メールアドレスでログインして元のページへ戻る", async () => {
    const { authorizationUrl, stateCookie } = await startLogin("/cats?x=1");

    expect(authorizationUrl.origin + authorizationUrl.pathname).toBe(
      `${TENANT}/authorize`,
    );
    expect(authorizationUrl.searchParams.get("scope")).toBe("openid email");
    expect(authorizationUrl.searchParams.get("redirect_uri")).toBe(
      `${ORIGIN}/login/callback`,
    );
    expect(stateCookie?.httpOnly).toBe(true);
    expect(stateCookie?.sameSite).toBe("lax");
    expect(stateCookie?.path).toBe("/login/callback");

    idTokenClaims = {
      email: "Owner@Example.com",
      email_verified: true,
      nonce: authorizationUrl.searchParams.get("nonce"),
    };
    const response = await callback(
      callbackRequest(
        {
          code: "auth-code",
          state: authorizationUrl.searchParams.get("state") ?? "",
        },
        stateCookie?.value,
      ),
    );

    expect(response.status).toBe(307);
    expect(response.headers.get("location")).toBe(`${ORIGIN}/cats?x=1`);
    expect(response.cookies.get(SESSION_COOKIE_NAME)?.value).toBe(
      "session-token",
    );
    expect(response.cookies.get(OIDC_STATE_COOKIE_NAME)?.value).toBe("");
    // ログインしたブラウザの User-Agent をセッションに保存する（端末一覧の表示用）
    expect(loginWithEmail).toHaveBeenCalledWith(
      "Owner@Example.com",
      env,
      USER_AGENT,
    );

    // 認可コードは PKCE の code_verifier・client secret と一緒に交換する
    const [tokenRequest] = tokenRequests;
    expect(tokenRequest.get("code")).toBe("auth-code");
    expect(tokenRequest.get("client_secret")).toBe("client-secret");
    expect(
      await createCodeChallenge(tokenRequest.get("code_verifier") ?? ""),
    ).toBe(authorizationUrl.searchParams.get("code_challenge"));
  });

  it("Auth0 のメールのコードの画面を直接開く", async () => {
    const { authorizationUrl } = await startLogin("/");
    expect(authorizationUrl.searchParams.get("connection")).toBe("email");
  });

  it("state が一致しなければログインせず、エラーを表示する", async () => {
    const { stateCookie } = await startLogin("/cats");

    const response = await callback(
      callbackRequest(
        { code: "auth-code", state: "forged" },
        stateCookie?.value,
      ),
    );

    expect(response.headers.get("location")).toBe(
      `${ORIGIN}/login?error=1&callbackUrl=%2Fcats`,
    );
    expect(response.cookies.get(SESSION_COOKIE_NAME)).toBeUndefined();
    expect(loginWithEmail).not.toHaveBeenCalled();
    expect(tokenRequests).toHaveLength(0);
  });

  it("state の Cookie がなければログインしない", async () => {
    const response = await callback(
      callbackRequest({ code: "auth-code", state: "state" }),
    );

    expect(response.headers.get("location")).toBe(`${ORIGIN}/login?error=1`);
    expect(loginWithEmail).not.toHaveBeenCalled();
  });

  it("Auth0 がエラーを返したらログインしない", async () => {
    const { authorizationUrl, stateCookie } = await startLogin("/");

    const response = await callback(
      callbackRequest(
        {
          error: "access_denied",
          state: authorizationUrl.searchParams.get("state") ?? "",
        },
        stateCookie?.value,
      ),
    );

    expect(response.headers.get("location")).toBe(
      `${ORIGIN}/login?error=1&callbackUrl=%2F`,
    );
    expect(loginWithEmail).not.toHaveBeenCalled();
    // URL の値（誰でも好きな値を入れられる）は、Mackerel に送る構造化イベントに入れない
    expect(vi.mocked(console.error).mock.calls).toEqual([
      [
        {
          event: "app.error",
          message: "ログインに失敗しました: Auth0 がエラーを返しました",
        },
      ],
      [
        "ログインに失敗しました: Auth0 がエラーを返しました",
        { auth0Error: "access_denied" },
      ],
    ]);
  });

  it("ID トークンの nonce が一致しなければログインしない", async () => {
    const { authorizationUrl, stateCookie } = await startLogin("/");

    idTokenClaims = {
      email: "owner@example.com",
      email_verified: true,
      nonce: "other-nonce",
    };
    const response = await callback(
      callbackRequest(
        {
          code: "auth-code",
          state: authorizationUrl.searchParams.get("state") ?? "",
        },
        stateCookie?.value,
      ),
    );

    expect(response.headers.get("location")).toBe(
      `${ORIGIN}/login?error=1&callbackUrl=%2F`,
    );
    expect(loginWithEmail).not.toHaveBeenCalled();
  });

  it("メールアドレスが確認されていなければログインせず、確認を促す", async () => {
    const { authorizationUrl, stateCookie } = await startLogin("/cats");

    idTokenClaims = {
      email: "owner@example.com",
      email_verified: false,
      nonce: authorizationUrl.searchParams.get("nonce"),
    };
    const response = await callback(
      callbackRequest(
        {
          code: "auth-code",
          state: authorizationUrl.searchParams.get("state") ?? "",
        },
        stateCookie?.value,
      ),
    );

    expect(response.headers.get("location")).toBe(
      `${ORIGIN}/login?error=unverified-email&callbackUrl=%2Fcats`,
    );
    expect(response.cookies.get(SESSION_COOKIE_NAME)).toBeUndefined();
    expect(loginWithEmail).not.toHaveBeenCalled();
  });
});

describe("/login/app → /login/callback", () => {
  const openLogin = (query: Record<string, string>) =>
    startApp(
      new NextRequest(`${ORIGIN}/login/app?${new URLSearchParams(query)}`),
    );

  async function startAppLogin() {
    const response = await openLogin(APP_REQUEST);
    return {
      authorizationUrl: new URL(response.headers.get("location") ?? ""),
      stateCookie: response.cookies.get(APP_OIDC_STATE_COOKIE_NAME)?.value,
    };
  }

  const appCallback = (query: Record<string, string>, cookie?: string) =>
    callback(callbackRequest(query, cookie, APP_OIDC_STATE_COOKIE_NAME));

  it("Auth0 でログインすると、ブラウザにはセッションを作らず、アプリの戻り先にコードを渡す", async () => {
    const { authorizationUrl, stateCookie } = await startAppLogin();
    expect(authorizationUrl.origin).toBe(TENANT);
    expect(authorizationUrl.searchParams.get("prompt")).toBe("login");
    // アプリの state・code_challenge は、Auth0 との間のものとは別にする
    expect(authorizationUrl.searchParams.get("state")).not.toBe(
      APP_REQUEST.state,
    );

    idTokenClaims = {
      email: "owner@example.com",
      email_verified: true,
      nonce: authorizationUrl.searchParams.get("nonce"),
    };
    const response = await appCallback(
      {
        code: "auth-code",
        state: authorizationUrl.searchParams.get("state") ?? "",
      },
      stateCookie,
    );

    expect(response.status).toBe(302);
    expect(response.headers.get("location")).toBe(
      "app.canshi:/login/callback?code=app-code&state=app-state",
    );
    expect(response.cookies.get(SESSION_COOKIE_NAME)).toBeUndefined();
    expect(response.cookies.get(APP_OIDC_STATE_COOKIE_NAME)?.value).toBe("");
    expect(loginWithEmail).not.toHaveBeenCalled();
    expect(issueAppLoginCode).toHaveBeenCalledWith(
      "owner@example.com",
      {
        redirectUri: APP_REQUEST.redirect_uri,
        codeChallenge: APP_REQUEST.code_challenge,
        state: APP_REQUEST.state,
      },
      env,
    );
  });

  it("Auth0 でログインをやめたら、アプリに access_denied を返す", async () => {
    const { authorizationUrl, stateCookie } = await startAppLogin();

    const response = await appCallback(
      {
        error: "access_denied",
        state: authorizationUrl.searchParams.get("state") ?? "",
      },
      stateCookie,
    );

    expect(response.headers.get("location")).toBe(
      "app.canshi:/login/callback?error=access_denied&state=app-state",
    );
    expect(issueAppLoginCode).not.toHaveBeenCalled();
  });

  it("state が一致しなければ、アプリには移らず、アプリのログインの途中の値も消さない", async () => {
    const { stateCookie } = await startAppLogin();

    const response = await appCallback(
      { error: "access_denied", state: "forged" },
      stateCookie,
    );

    expect(response.headers.get("location")).toBe(`${ORIGIN}/login?error=1`);
    expect(response.cookies.get(APP_OIDC_STATE_COOKIE_NAME)).toBeUndefined();
  });

  it("登録していない戻り先では、Auth0 にもアプリにも移らずに断る", async () => {
    const response = await openLogin({
      ...APP_REQUEST,
      redirect_uri: "evil.example:/login/callback",
    });

    expect(response.status).toBe(400);
    expect(response.headers.get("location")).toBeNull();
  });
});
