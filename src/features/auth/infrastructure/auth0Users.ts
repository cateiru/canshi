import { AUTH0_CONNECTION, type OidcConfig } from "./oidc";

/*
 * Auth0 の Management API で、ログインの情報（Auth0 のユーザー）を消す。ログインに使うアプリケーション
 * （`CANSHI`）の Client Credentials でトークンを受け取る。権限は `read:users`・`delete:users` だけを
 * 与えている（`infra/auth0/clients.tf`）
 */

/** Auth0 の応答を待つ時間の上限 */
const AUTH0_TIMEOUT_MS = 10_000;

type Auth0User = { user_id: string; identities?: { connection?: string }[] };

/**
 * メールアドレスの Auth0 のユーザーを消す。いなければ何もしない。
 * 失敗したときは例外を投げる。例外のメッセージには、メールアドレスや応答の中身を入れない
 */
export async function deleteAuth0Users(
  config: OidcConfig,
  email: string,
): Promise<void> {
  const baseUrl = `https://${config.domain}`;
  const accessToken = await getManagementToken(config, baseUrl);
  const request = async (path: string, method: "GET" | "DELETE") => {
    const response = await fetch(`${baseUrl}/api/v2/${path}`, {
      method,
      headers: {
        Authorization: `Bearer ${accessToken}`,
        Accept: "application/json",
      },
      signal: AbortSignal.timeout(AUTH0_TIMEOUT_MS),
    });
    if (!response.ok) {
      throw new Error(
        `Auth0 の Management API でエラーになりました（${method}、${response.status}）`,
      );
    }
    return response;
  };

  // このエンドポイントは大文字・小文字を区別する。Auth0 はメールアドレスを小文字で保存するため、小文字で探す
  const found = await request(
    `users-by-email?${new URLSearchParams({ email: email.toLowerCase() })}`,
    "GET",
  );
  const auth0Users = (await found.json()) as Auth0User[];
  for (const { user_id, identities } of auth0Users) {
    // ログインに使っている接続のユーザーだけを消す
    if (identities?.some(({ connection }) => connection === AUTH0_CONNECTION)) {
      await request(`users/${encodeURIComponent(user_id)}`, "DELETE");
    }
  }
}

async function getManagementToken(
  config: OidcConfig,
  baseUrl: string,
): Promise<string> {
  const response = await fetch(`${baseUrl}/oauth/token`, {
    method: "POST",
    headers: {
      "Content-Type": "application/x-www-form-urlencoded",
      Accept: "application/json",
    },
    body: new URLSearchParams({
      grant_type: "client_credentials",
      client_id: config.clientId,
      client_secret: config.clientSecret,
      audience: `${baseUrl}/api/v2/`,
    }),
    signal: AbortSignal.timeout(AUTH0_TIMEOUT_MS),
  });
  if (!response.ok) {
    throw new Error(
      `Auth0 の Management API のトークンを受け取れませんでした（${response.status}）`,
    );
  }
  const body = (await response.json()) as { access_token?: unknown };
  if (typeof body.access_token !== "string") {
    throw new Error("トークンのレスポンスに access_token がありません");
  }
  return body.access_token;
}
