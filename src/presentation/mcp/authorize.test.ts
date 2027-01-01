// @vitest-environment node
import type { OAuthHelpers } from "@cloudflare/workers-oauth-provider";
import { beforeEach, describe, expect, it, vi } from "vitest";

// `@cloudflare/workers-oauth-provider` は Workers のランタイムにしか無い
// `cloudflare:workers` を import し Node.js では読み込めないため、使うクラスだけを置き換える
vi.mock("@cloudflare/workers-oauth-provider", () => ({
  AuthorizationError: class AuthorizationError extends Error {
    readonly code: string;
    readonly description: string;
    readonly redirectUri?: string;
    readonly state?: string;
    readonly issuer?: string;
    // 実物はライブラリが戻り先を確かめたときだけ組み立てる。テストでは後から付ける
    readonly redirectTo?: string;
    constructor(
      code: string,
      options: {
        description: string;
        redirectUri?: string;
        state?: string;
        issuer?: string;
      },
    ) {
      super(options.description);
      this.code = code;
      this.description = options.description;
      this.redirectUri = options.redirectUri;
      this.state = options.state;
      this.issuer = options.issuer;
    }
  },
  CimdFetchError: class CimdFetchError extends Error {},
}));

vi.mock("@/infrastructure/auth/sessions", () => ({
  getSession: vi.fn(),
  refreshSession: vi.fn(),
}));

const PERMISSION_TREE = { households: [], catalogOperations: null };
vi.mock("@/infrastructure/mcp/permissions", () => ({
  saveMcpPermissionsFromForm: vi.fn(async () => true),
  getMcpPermissionTree: vi.fn(async () => PERMISSION_TREE),
}));

const { AuthorizationError, CimdFetchError } = await import(
  "@cloudflare/workers-oauth-provider"
);
const { getSession, refreshSession } = await import(
  "@/infrastructure/auth/sessions"
);
const { getMcpPermissionTree, saveMcpPermissionsFromForm } = await import(
  "@/infrastructure/mcp/permissions"
);
const { withMcpAuthorize } = await import("./authorize");

const ORIGIN = "https://canshi.example.test";
const AUTHORIZE_QUERY =
  "response_type=code&client_id=client-1&redirect_uri=https%3A%2F%2Fclient.example.test%2Fcb&state=xyz&code_challenge=abc&code_challenge_method=S256";
const AUTHORIZE_URL = `${ORIGIN}/oauth/authorize?${AUTHORIZE_QUERY}`;
const CONSENT_URL = `${ORIGIN}/oauth/consent?${AUTHORIZE_QUERY}`;

const authRequest = {
  responseType: "code",
  clientId: "client-1",
  redirectUri: "https://client.example.test/cb",
  scope: [],
  state: "xyz",
  codeChallenge: "abc",
  codeChallengeMethod: "S256",
  issuer: ORIGIN,
};

function setup() {
  const helpers = {
    parseAuthRequest: vi.fn(async () => authRequest),
    lookupClient: vi.fn(async () => ({ clientName: "テストのアプリ" })),
    completeAuthorization: vi.fn(async () => ({
      redirectTo: "https://client.example.test/cb?code=the-code&state=xyz",
    })),
  };
  const next = { fetch: vi.fn(async () => new Response("next")) };
  const assets = {
    fetch: vi.fn(
      async (_url: URL) =>
        new Response("画面", {
          headers: { "Cache-Control": "public, max-age=0, must-revalidate" },
        }),
    ),
  };
  const env = {
    DB: {} as D1Database,
    ASSETS: assets,
    OAUTH_PROVIDER: helpers as unknown as OAuthHelpers,
  } as unknown as Env;
  const handler = withMcpAuthorize(next);
  const fetch = (request: Request) =>
    // biome-ignore lint/style/noNonNullAssertion: withMcpAuthorize は fetch を必ず返す
    handler.fetch!(
      request as Parameters<NonNullable<typeof handler.fetch>>[0],
      env,
      {} as ExecutionContext,
    );
  return { helpers, next, assets, fetch };
}

const SESSION = {
  id: "session-1",
  user: { id: "user-1", name: "たろう" },
} as Awaited<ReturnType<typeof getSession>>;
const COOKIE = { Cookie: "__Host-canshi-session=session-token" };

const DEFAULT_HEADERS = {
  Origin: ORIGIN,
  Cookie: "__Host-canshi-session=session-token",
};

function approvalRequest(
  decision: string,
  headers: Record<string, string> = DEFAULT_HEADERS,
  fields: Record<string, string> = {},
) {
  return new Request(AUTHORIZE_URL, {
    method: "POST",
    headers,
    body: new URLSearchParams({ decision, ...fields }),
  });
}

const PERMISSIONS_FIELD = {
  mcpPermissions: JSON.stringify({
    readableHouseholdIds: ["house-1"],
    readableCatIds: ["cat-1"],
    readableRecordTypes: {},
  }),
};

beforeEach(() => {
  vi.mocked(getSession).mockReset();
  vi.mocked(saveMcpPermissionsFromForm).mockClear();
});

describe("withMcpAuthorize", () => {
  it("GET では認可リクエストを検証してから、同意画面を開く", async () => {
    const { helpers, assets, fetch } = setup();
    vi.mocked(getSession).mockResolvedValueOnce(SESSION);

    const response = await fetch(
      new Request(AUTHORIZE_URL, { headers: COOKIE }),
    );

    expect(helpers.parseAuthRequest).toHaveBeenCalledOnce();
    expect(assets.fetch).toHaveBeenCalledWith(new URL("/", ORIGIN));
    expect(await response.text()).toBe("画面");
    // ほかのサイトに埋め込ませず、URL（state など）を外へ送らない
    expect(response.headers.get("X-Frame-Options")).toBe("DENY");
    expect(response.headers.get("Content-Security-Policy")).toBe(
      "frame-ancestors 'none'",
    );
    expect(response.headers.get("Referrer-Policy")).toBe("same-origin");
    expect(response.headers.get("Cache-Control")).toBe("private, no-store");
  });

  it("GET で未ログインならログイン画面へ送り、ログイン後に同意画面へ戻す", async () => {
    const { assets, fetch } = setup();

    const response = await fetch(new Request(AUTHORIZE_URL));

    const location = new URL(response.headers.get("Location") ?? "");
    expect(location.pathname).toBe("/login");
    expect(location.searchParams.get("callbackUrl")).toBe(
      `/oauth/authorize?${AUTHORIZE_QUERY}`,
    );
    expect(assets.fetch).not.toHaveBeenCalled();
  });

  it("GET で戻り先のわからない不正なリクエストは 400 にし、同意画面を出さない", async () => {
    const { helpers, assets, fetch } = setup();
    helpers.parseAuthRequest.mockRejectedValueOnce(
      new AuthorizationError("invalid_request", {
        description: "Invalid client_id",
      }),
    );

    const response = await fetch(new Request(AUTHORIZE_URL));

    expect(response.status).toBe(400);
    expect(assets.fetch).not.toHaveBeenCalled();
  });

  it("GET で戻り先を確かめられた不正なリクエストは、ライブラリが組み立てたエラーの戻り先へ戻す", async () => {
    const { helpers, fetch } = setup();
    const redirectTo =
      "https://client.example.test/cb?error=invalid_request&error_description=PKCE+is+required&state=xyz";
    helpers.parseAuthRequest.mockRejectedValueOnce(
      Object.assign(
        new AuthorizationError("invalid_request", {
          description: "PKCE is required",
          redirectUri: "https://client.example.test/cb",
          state: "xyz",
        }),
        { redirectTo },
      ),
    );

    const response = await fetch(new Request(AUTHORIZE_URL));

    expect(response.status).toBe(302);
    expect(response.headers.get("Location")).toBe(redirectTo);
  });

  it("GET で戻り先を確かめられなかった不正なリクエストは、戻り先があっても戻さず 400 にする", async () => {
    const { helpers, assets, fetch } = setup();
    helpers.parseAuthRequest.mockRejectedValueOnce(
      new AuthorizationError("invalid_request", {
        description: "Invalid redirect URI",
        redirectUri: "https://attacker.example.test/cb",
        state: "xyz",
      }),
    );

    const response = await fetch(new Request(AUTHORIZE_URL));

    expect(response.status).toBe(400);
    expect(assets.fetch).not.toHaveBeenCalled();
  });

  it("GET でクライアントの情報を置いた URL（CIMD）を取得できなければ 400 にする", async () => {
    const { helpers, assets, fetch } = setup();
    helpers.parseAuthRequest.mockRejectedValueOnce(
      new CimdFetchError(
        "https://client.example.test/client-metadata.json",
        new Error("fetch failed"),
      ),
    );

    const response = await fetch(new Request(AUTHORIZE_URL));

    expect(response.status).toBe(400);
    expect(assets.fetch).not.toHaveBeenCalled();
  });

  it("セッショントークンが切れていれば作り直し、ログイン画面へ送らずに Cookie を付ける", async () => {
    const { fetch } = setup();
    vi.mocked(getSession).mockResolvedValueOnce(SESSION);
    vi.mocked(refreshSession).mockResolvedValueOnce({
      token: "next-session",
      expiresAt: new Date(Date.now() + 60_000),
      refreshToken: "next-refresh",
      refreshExpiresAt: new Date(Date.now() + 60_000),
    });

    const response = await fetch(
      new Request(AUTHORIZE_URL, {
        headers: { Cookie: "__Host-canshi-refresh=refresh-token" },
      }),
    );

    expect(await response.text()).toBe("画面");
    expect(refreshSession).toHaveBeenCalledWith("refresh-token", {});
    expect(response.headers.getSetCookie()).toEqual([
      expect.stringContaining("__Host-canshi-session=next-session;"),
      expect.stringContaining("__Host-canshi-refresh=next-refresh;"),
    ]);
  });

  it("同意画面には、検証した接続先と、ログイン中のユーザーの範囲を返す", async () => {
    const { helpers, next, fetch } = setup();
    vi.mocked(getSession).mockResolvedValueOnce(SESSION);

    const response = await fetch(new Request(CONSENT_URL, { headers: COOKIE }));

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      clientName: "テストのアプリ",
      redirectUri: "https://client.example.test/cb",
      userName: "たろう",
      permissionTree: PERMISSION_TREE,
    });
    expect(helpers.lookupClient).toHaveBeenCalledWith("client-1");
    expect(getMcpPermissionTree).toHaveBeenCalledWith("user-1", "client-1", {});
    expect(next.fetch).not.toHaveBeenCalled();
  });

  it("CIMD のクライアント（ID が URL）でも、同じ形で返す。名前が空なら null にする", async () => {
    const { helpers, fetch } = setup();
    vi.mocked(getSession).mockResolvedValueOnce(SESSION);
    const clientId = "https://client.example.test/oauth/client.json";
    helpers.parseAuthRequest.mockResolvedValueOnce({
      ...authRequest,
      clientId,
    });
    helpers.lookupClient.mockResolvedValueOnce({ clientName: "" });

    const response = await fetch(new Request(CONSENT_URL, { headers: COOKIE }));

    expect(helpers.lookupClient).toHaveBeenCalledWith(clientId);
    expect(await response.json()).toMatchObject({
      clientName: null,
      redirectUri: "https://client.example.test/cb",
    });
  });

  it("同意画面の内容は、未ログインなら 401、正しくないリクエストなら 400 にし、何も見せない", async () => {
    const { helpers, fetch } = setup();
    expect((await fetch(new Request(CONSENT_URL))).status).toBe(401);
    expect(helpers.parseAuthRequest).not.toHaveBeenCalled();

    for (const redirectTo of [
      undefined,
      "https://client.example.test/cb?error=x",
    ]) {
      vi.mocked(getSession).mockResolvedValueOnce(SESSION);
      helpers.parseAuthRequest.mockRejectedValueOnce(
        Object.assign(
          new AuthorizationError("invalid_request", { description: "NG" }),
          { redirectTo },
        ),
      );
      const response = await fetch(
        new Request(CONSENT_URL, { headers: COOKIE }),
      );
      expect(response.status).toBe(400);
      expect(await response.json()).toEqual({ error: "Bad Request" });
    }
    expect(helpers.lookupClient).not.toHaveBeenCalled();
  });

  it("POST の「許可する」で、ログイン中のユーザーで認可を完了してクライアントへ戻す", async () => {
    const { helpers, fetch } = setup();
    vi.mocked(getSession).mockResolvedValueOnce(SESSION);

    const response = await fetch(approvalRequest("approve"));

    expect(getSession).toHaveBeenCalledWith("session-token", {});
    expect(helpers.completeAuthorization).toHaveBeenCalledWith({
      request: authRequest,
      userId: "user-1",
      metadata: { clientName: "テストのアプリ" },
      scope: [],
      props: { userId: "user-1" },
    });
    expect(response.status).toBe(303);
    expect(response.headers.get("Location")).toBe(
      "https://client.example.test/cb?code=the-code&state=xyz",
    );
  });

  it("POST の「許可する」で、選んだ読み取りの範囲をその接続の範囲として保存してから認可を完了する", async () => {
    const { helpers, fetch } = setup();
    vi.mocked(getSession).mockResolvedValueOnce(SESSION);

    const response = await fetch(
      approvalRequest("approve", DEFAULT_HEADERS, PERMISSIONS_FIELD),
    );

    expect(saveMcpPermissionsFromForm).toHaveBeenCalledTimes(1);
    const [userId, clientId, formData, d1] = vi.mocked(
      saveMcpPermissionsFromForm,
    ).mock.calls[0];
    expect(userId).toBe("user-1");
    expect(clientId).toBe("client-1");
    expect(formData.get("mcpPermissions")).toBe(
      PERMISSIONS_FIELD.mcpPermissions,
    );
    expect(d1).toEqual({});
    expect(helpers.completeAuthorization).toHaveBeenCalledTimes(1);
    expect(response.status).toBe(303);
  });

  it("POST の「許可する」で読み取りの範囲が正しくなければ、認可せずに 400 にする", async () => {
    const { helpers, fetch } = setup();
    vi.mocked(getSession).mockResolvedValueOnce(SESSION);
    vi.mocked(saveMcpPermissionsFromForm).mockResolvedValueOnce(false);

    const response = await fetch(
      approvalRequest("approve", DEFAULT_HEADERS, { mcpPermissions: "{" }),
    );

    expect(response.status).toBe(400);
    expect(helpers.completeAuthorization).not.toHaveBeenCalled();
  });

  it("POST の「許可する」で読み取りの範囲の項目が無ければ、範囲は変えずに認可を完了する", async () => {
    const { helpers, fetch } = setup();
    vi.mocked(getSession).mockResolvedValueOnce(SESSION);

    const response = await fetch(approvalRequest("approve"));

    expect(saveMcpPermissionsFromForm).not.toHaveBeenCalled();
    expect(helpers.completeAuthorization).toHaveBeenCalledTimes(1);
    expect(response.status).toBe(303);
  });

  it("POST の「許可しない」では認可せず、access_denied を付けてクライアントへ戻す", async () => {
    const { helpers, fetch } = setup();
    vi.mocked(getSession).mockResolvedValueOnce(SESSION);

    const response = await fetch(
      approvalRequest("deny", DEFAULT_HEADERS, PERMISSIONS_FIELD),
    );

    expect(helpers.completeAuthorization).not.toHaveBeenCalled();
    // 許可しないときは、読み取りの範囲も変えない
    expect(saveMcpPermissionsFromForm).not.toHaveBeenCalled();
    expect(response.status).toBe(303);
    const location = new URL(response.headers.get("Location") ?? "");
    expect(location.searchParams.get("error")).toBe("access_denied");
    expect(location.searchParams.get("state")).toBe("xyz");
    expect(location.searchParams.get("iss")).toBe(ORIGIN);
  });

  it("POST が別サイトから送られた場合は 403 にする", async () => {
    const { helpers, fetch } = setup();
    vi.mocked(getSession).mockResolvedValue(SESSION);

    const crossSiteHeaders: Record<string, string>[] = [
      {
        Origin: "https://evil.example.test",
        Cookie: "__Host-canshi-session=t",
      },
      { Cookie: "__Host-canshi-session=t" },
    ];
    for (const headers of crossSiteHeaders) {
      const response = await fetch(approvalRequest("approve", headers));
      expect(response.status).toBe(403);
    }
    expect(helpers.completeAuthorization).not.toHaveBeenCalled();
  });

  it("POST で未ログインならログイン画面へ送り、ログイン後に同意画面へ戻す", async () => {
    const { helpers, fetch } = setup();
    // beforeEach で戻り値を消しているため、セッションに対応するユーザーはいない

    const response = await fetch(approvalRequest("approve"));

    expect(response.status).toBe(303);
    const location = new URL(response.headers.get("Location") ?? "");
    expect(location.pathname).toBe("/login");
    expect(location.searchParams.get("callbackUrl")).toBe(
      `/oauth/authorize?${AUTHORIZE_QUERY}`,
    );
    expect(helpers.completeAuthorization).not.toHaveBeenCalled();
  });

  it("OAuthProvider が処理しない /.well-known/ 配下はログイン画面へ送らず 404 にする", async () => {
    const { next, fetch } = setup();

    for (const path of [
      "/.well-known/oauth-authorization-server/mcp",
      "/.well-known/openid-configuration/mcp",
    ]) {
      const response = await fetch(new Request(`${ORIGIN}${path}`));
      expect(response.status).toBe(404);
    }
    expect(next.fetch).not.toHaveBeenCalled();
  });

  it("OIDC discovery には OAuth のエンドポイントを返す", async () => {
    const { next, fetch } = setup();

    const response = await fetch(
      new Request(`${ORIGIN}/.well-known/openid-configuration`),
    );

    expect(next.fetch).not.toHaveBeenCalled();
    expect(await response.json()).toMatchObject({
      issuer: ORIGIN,
      authorization_endpoint: `${ORIGIN}/oauth/authorize`,
      token_endpoint: `${ORIGIN}/oauth/token`,
      registration_endpoint: `${ORIGIN}/oauth/register`,
      client_id_metadata_document_supported: true,
    });
  });
});
