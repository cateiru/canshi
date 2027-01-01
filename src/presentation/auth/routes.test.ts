// @vitest-environment node
import { exportJWK, generateKeyPair, SignJWT } from "jose";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { createTestDb, TEST_D1 } from "@/db/testing/testDb";
import {
  APP_COMPATIBILITY_PATH,
  MINIMUM_APP_VERSIONS,
} from "@/domain/auth/appVersion";
import {
  APP_OIDC_STATE_COOKIE_NAME,
  createCodeChallenge,
  OIDC_STATE_COOKIE_NAME,
} from "@/infrastructure/auth/oidc";
import { createSession } from "@/infrastructure/auth/sessions";
import {
  createTestServer,
  TEST_ORIGIN as ORIGIN,
  setCookieOf,
} from "@/server/testing/testServer";
import { insertHouseholds } from "@/testing/graphql/fixtures";
import { defineAuthRoutes } from "./routes";
import { sessionCookieNames } from "./sessionCookies";

const { session: SESSION_COOKIE_NAME, refresh: REFRESH_COOKIE_NAME } =
  sessionCookieNames(ORIGIN);
const USER_AGENT =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Mobile/15E148 Safari/604.1";
const CLIENT_ID = "auth0-client-id";
const AUTH0_DOMAIN = "canshi-test.jp.auth0.com";
const TENANT = `https://${AUTH0_DOMAIN}`;
const ISSUER = `${TENANT}/`;
const DISCOVERY_URL = `${TENANT}/.well-known/openid-configuration`;
const env = {
  DB: TEST_D1,
  AUTH0_DOMAIN,
  AUTH0_CLIENT_ID: CLIENT_ID,
  AUTH0_CLIENT_SECRET: "client-secret",
};

vi.mock("@/db/client", () => import("@/db/testing/testDb"));

const loginWithEmail = vi.fn();
vi.mock("@/application/auth/login", () => ({
  loginWithEmail: (...args: unknown[]) => loginWithEmail(...args),
}));

const issueAppLoginCode = vi.fn();
const exchangeAppLoginToken = vi.fn();
vi.mock("@/application/auth/appLogin", () => ({
  issueAppLoginCode: (...args: unknown[]) => issueAppLoginCode(...args),
  exchangeAppLoginToken: (...args: unknown[]) => exchangeAppLoginToken(...args),
}));

const { request } = createTestServer(defineAuthRoutes, env);

const APP_REQUEST = {
  redirect_uri: "app.canshi:/login/callback",
  code_challenge: "E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM",
  code_challenge_method: "S256",
  state: "app-state",
};

const TOKENS = {
  token: "session-token",
  expiresAt: new Date(Date.now() + 60_000),
  refreshToken: "refresh-token",
  refreshExpiresAt: new Date(Date.now() + 600_000),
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
  loginWithEmail.mockResolvedValue({ tokens: TOKENS });
  exchangeAppLoginToken.mockReset();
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
  const response = await request(`/login/start?${query}`);
  expect(response.status).toBe(307);
  const authorizationUrl = new URL(response.headers.get("location") ?? "");
  const stateCookie = setCookieOf(response, OIDC_STATE_COOKIE_NAME);
  // Cookie を含む応答は、どこにも残さない
  expect(response.headers.get("Cache-Control")).toBe("private, no-store");
  return { authorizationUrl, stateCookie };
}

function callback(
  query: Record<string, string>,
  cookie?: string,
  cookieName = OIDC_STATE_COOKIE_NAME,
) {
  return request(`/login/callback?${new URLSearchParams(query)}`, {
    headers: {
      "user-agent": USER_AGENT,
      ...(cookie ? { cookie: `${cookieName}=${cookie}` } : {}),
    },
  });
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
    expect(stateCookie?.attributes).toEqual(
      expect.arrayContaining([
        "HttpOnly",
        "SameSite=Lax",
        "Secure",
        "Path=/login/callback",
      ]),
    );

    idTokenClaims = {
      email: "Owner@Example.com",
      email_verified: true,
      nonce: authorizationUrl.searchParams.get("nonce"),
    };
    const response = await callback(
      {
        code: "auth-code",
        state: authorizationUrl.searchParams.get("state") ?? "",
      },
      stateCookie?.value,
    );

    expect(response.status).toBe(307);
    expect(response.headers.get("location")).toBe(`${ORIGIN}/cats?x=1`);
    expect(setCookieOf(response, SESSION_COOKIE_NAME)?.value).toBe(
      "session-token",
    );
    expect(setCookieOf(response, REFRESH_COOKIE_NAME)?.value).toBe(
      "refresh-token",
    );
    for (const name of [SESSION_COOKIE_NAME, REFRESH_COOKIE_NAME]) {
      expect(name).toMatch(/^__Host-/);
      expect(setCookieOf(response, name)?.attributes).toEqual(
        expect.arrayContaining([
          "HttpOnly",
          "Secure",
          "SameSite=Lax",
          "Path=/",
        ]),
      );
    }
    expect(setCookieOf(response, OIDC_STATE_COOKIE_NAME)?.value).toBe("");
    // ログインしたブラウザの User-Agent をセッションに保存する（端末一覧の表示用）
    expect(loginWithEmail).toHaveBeenCalledWith(
      "Owner@Example.com",
      USER_AGENT,
      env.DB,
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
      { code: "auth-code", state: "forged" },
      stateCookie?.value,
    );

    expect(response.headers.get("location")).toBe(
      `${ORIGIN}/login?error=1&callbackUrl=%2Fcats`,
    );
    expect(setCookieOf(response, SESSION_COOKIE_NAME)).toBeUndefined();
    expect(loginWithEmail).not.toHaveBeenCalled();
    expect(tokenRequests).toHaveLength(0);
  });

  it("state の Cookie がなければログインしない", async () => {
    const response = await callback({ code: "auth-code", state: "state" });

    expect(response.headers.get("location")).toBe(`${ORIGIN}/login?error=1`);
    expect(loginWithEmail).not.toHaveBeenCalled();
  });

  it("Auth0 がエラーを返したらログインしない", async () => {
    const { authorizationUrl, stateCookie } = await startLogin("/");

    const response = await callback(
      {
        error: "access_denied",
        state: authorizationUrl.searchParams.get("state") ?? "",
      },
      stateCookie?.value,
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
      {
        code: "auth-code",
        state: authorizationUrl.searchParams.get("state") ?? "",
      },
      stateCookie?.value,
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
      {
        code: "auth-code",
        state: authorizationUrl.searchParams.get("state") ?? "",
      },
      stateCookie?.value,
    );

    expect(response.headers.get("location")).toBe(
      `${ORIGIN}/login?error=unverified-email&callbackUrl=%2Fcats`,
    );
    expect(setCookieOf(response, SESSION_COOKIE_NAME)).toBeUndefined();
    expect(loginWithEmail).not.toHaveBeenCalled();
  });
});

describe("/login/app → /login/callback", () => {
  const openLogin = (query: Record<string, string>) =>
    request(`/login/app?${new URLSearchParams(query)}`);

  async function startAppLogin() {
    const response = await openLogin(APP_REQUEST);
    return {
      authorizationUrl: new URL(response.headers.get("location") ?? ""),
      stateCookie: setCookieOf(response, APP_OIDC_STATE_COOKIE_NAME)?.value,
    };
  }

  const appCallback = (query: Record<string, string>, cookie?: string) =>
    callback(query, cookie, APP_OIDC_STATE_COOKIE_NAME);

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
    expect(setCookieOf(response, SESSION_COOKIE_NAME)).toBeUndefined();
    expect(setCookieOf(response, APP_OIDC_STATE_COOKIE_NAME)?.value).toBe("");
    expect(loginWithEmail).not.toHaveBeenCalled();
    expect(issueAppLoginCode).toHaveBeenCalledWith(
      "owner@example.com",
      {
        redirectUri: APP_REQUEST.redirect_uri,
        codeChallenge: APP_REQUEST.code_challenge,
        state: APP_REQUEST.state,
      },
      env.DB,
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
    expect(setCookieOf(response, APP_OIDC_STATE_COOKIE_NAME)).toBeUndefined();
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

describe("POST /api/app/login/token", () => {
  const VALID = {
    grant_type: "authorization_code",
    code: "code-1",
    code_verifier: "dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk",
    redirect_uri: "app.canshi:/login/callback",
  };
  const APP_USER_AGENT = "CANSHI/1.0.0 (iPhone; iOS 26.1)";
  const post = (body: Record<string, string>) =>
    request("/api/app/login/token", {
      method: "POST",
      headers: { "User-Agent": APP_USER_AGENT },
      body: new URLSearchParams(body),
    });

  it("OAuth のトークンエンドポイントの形で、セッションのトークンを返す", async () => {
    exchangeAppLoginToken.mockResolvedValue({
      ...TOKENS,
      expiresAt: new Date(Date.now() + 60_500),
    });

    const response = await post(VALID);

    expect(response.status).toBe(200);
    expect(response.headers.get("Cache-Control")).toBe("no-store");
    expect(await response.json()).toEqual({
      access_token: "session-token",
      token_type: "Bearer",
      expires_in: 60,
      refresh_token: "refresh-token",
    });
    expect(exchangeAppLoginToken).toHaveBeenCalledWith(
      {
        grantType: "authorization_code",
        code: VALID.code,
        codeVerifier: VALID.code_verifier,
        redirectUri: VALID.redirect_uri,
      },
      APP_USER_AGENT,
      TEST_D1,
    );
  });

  it("リフレッシュトークンを渡すと、新しいトークンを返す", async () => {
    exchangeAppLoginToken.mockResolvedValue(TOKENS);

    const response = await post({
      grant_type: "refresh_token",
      refresh_token: "old-refresh-token",
    });

    expect(await response.json()).toMatchObject({
      access_token: "session-token",
      refresh_token: "refresh-token",
    });
    expect(exchangeAppLoginToken).toHaveBeenCalledWith(
      { grantType: "refresh_token", refreshToken: "old-refresh-token" },
      APP_USER_AGENT,
      TEST_D1,
    );
  });

  it("交換できないコードは invalid_grant で断る", async () => {
    exchangeAppLoginToken.mockResolvedValue(null);

    const response = await post(VALID);

    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({ error: "invalid_grant" });
  });

  it("値が揃っていなければ、コードを使わずに断る", async () => {
    const response = await post({ ...VALID, code_verifier: "" });

    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({ error: "invalid_request" });
    expect(exchangeAppLoginToken).not.toHaveBeenCalled();
  });
});

describe("GET /api/app/compatibility", () => {
  it("ログインしていなくても、iOS と Android の対応する最低の版を返す", async () => {
    const response = await request(APP_COMPATIBILITY_PATH);

    expect(await response.json()).toEqual({
      minimumVersion: MINIMUM_APP_VERSIONS,
    });
    expect(response.headers.get("Cache-Control")).toBe("public, max-age=300");
  });

  it("最低の版は、数字 3 つの形で書く", () => {
    for (const version of Object.values(MINIMUM_APP_VERSIONS)) {
      expect(version).toMatch(/^\d+\.\d+\.\d+$/);
    }
  });
});

describe("開発用のログイン", () => {
  const ORIGIN_HEADERS = { Origin: ORIGIN, "User-Agent": USER_AGENT };
  const preview = createTestServer(defineAuthRoutes, {
    DB: TEST_D1,
    DANGEROUSLY_ENABLE_DEVELOPMENT_LOGIN: "true",
  });
  const production = createTestServer(defineAuthRoutes, env);
  const login = (
    fields: Record<string, string>,
    headers: Record<string, string> = ORIGIN_HEADERS,
    server = preview,
  ) =>
    server.request("/login/development", {
      method: "POST",
      headers,
      body: new URLSearchParams(fields),
    });

  it("メールアドレスだけでログインし、遷移先へ GET で移る", async () => {
    const response = await login({
      email: "taro@example.com",
      callbackUrl: "/cats?x=1",
    });

    expect(response.status).toBe(303);
    expect(response.headers.get("Location")).toBe("/cats?x=1");
    expect(response.headers.get("Cache-Control")).toBe("private, no-store");
    expect(setCookieOf(response, SESSION_COOKIE_NAME)?.value).toBe(
      "session-token",
    );
    expect(loginWithEmail).toHaveBeenCalledWith(
      "taro@example.com",
      USER_AGENT,
      env.DB,
    );
  });

  it("アプリの外へは移らない", async () => {
    const response = await login({
      email: "taro@example.com",
      callbackUrl: "https://evil.example",
    });

    expect(response.headers.get("Location")).toBe("/");
  });

  it("本番・別のサイトから・メールアドレスでない値では、ログインさせない", async () => {
    const email = "taro@example.com";
    for (const [response, status] of [
      [await login({ email }, ORIGIN_HEADERS, production), 404],
      [await login({ email }, { Origin: "https://evil.example" }), 403],
      [await login({ email }, {}), 403],
      [await login({ email: "taro" }), 400],
    ] as const) {
      expect(response.status).toBe(status);
      expect(response.headers.getSetCookie()).toEqual([]);
    }
    expect(loginWithEmail).not.toHaveBeenCalled();
  });
});

describe("GET /api/login/options", () => {
  const read = async (env: object, headers?: Record<string, string>) => {
    const response = await createTestServer(defineAuthRoutes, {
      DB: TEST_D1,
      ...env,
    }).request("/api/login/options", { headers });
    return response.json();
  };

  it("開発用のログインを使う環境かどうかを返す", async () => {
    expect(await read({})).toEqual({
      developmentLogin: false,
      isLoggedIn: false,
      devPages: true,
    });
    expect(
      await read({ DANGEROUSLY_ENABLE_DEVELOPMENT_LOGIN: "true" }),
    ).toEqual({ developmentLogin: true, isLoggedIn: false, devPages: true });
  });

  it("本番のビルドでは、開発用ページを出さない。プレビューでは出す", async () => {
    vi.stubEnv("NODE_ENV", "production");
    expect(await read({})).toMatchObject({ devPages: false });
    expect(
      await read({ DANGEROUSLY_ENABLE_DEVELOPMENT_LOGIN: "true" }),
    ).toMatchObject({ devPages: true });
    vi.unstubAllEnvs();
  });

  it("ログインしているかを、セッションで確かめて返す", async () => {
    await insertHouseholds((await createTestDb()).db);
    const { token } = await createSession("user-1", undefined, TEST_D1);
    const cookie = (value: string) => ({
      Cookie: `${SESSION_COOKIE_NAME}=${value}`,
    });

    expect(await read({}, cookie(token))).toMatchObject({ isLoggedIn: true });
    expect(await read({}, cookie("unknown"))).toMatchObject({
      isLoggedIn: false,
    });
  });
});
