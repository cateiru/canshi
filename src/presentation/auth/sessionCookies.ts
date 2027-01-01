import { parse, serialize } from "hono/utils/cookie";
import type { SessionTokens } from "@/domain/auth/sessionToken";

/** セッショントークンの Cookie の名前。https では `sessionCookieNames` が `__Host-` を付ける */
export const SESSION_COOKIE_NAME = "canshi-session";

/** リフレッシュトークンの Cookie の名前。https では `sessionCookieNames` が `__Host-` を付ける */
export const REFRESH_COOKIE_NAME = "canshi-refresh";

const isHttps = (requestUrl: string) =>
  new URL(requestUrl).protocol === "https:";

/**
 * リクエストの URL で使う Cookie の名前。https では `__Host-` を付け、ほかのサブドメインや http の応答から
 * 上書きできないようにする。`__Host-` の Cookie は http では保存されないため、手元の環境（http）では付けない
 */
export function sessionCookieNames(requestUrl: string) {
  const prefix = isHttps(requestUrl) ? "__Host-" : "";
  return {
    session: `${prefix}${SESSION_COOKIE_NAME}`,
    refresh: `${prefix}${REFRESH_COOKIE_NAME}`,
  };
}

/** リクエストの Cookie にある 2 つのトークン */
export function readSessionCookies(request: Request) {
  const names = sessionCookieNames(request.url);
  const cookies = parse(request.headers.get("Cookie") ?? "");
  return {
    token: cookies[names.session] || null,
    refreshToken: cookies[names.refresh] || null,
  };
}

/** 2 つのトークンを保存する `Set-Cookie` の値 */
export function sessionSetCookies(
  { token, expiresAt, refreshToken, refreshExpiresAt }: SessionTokens,
  requestUrl: string,
): string[] {
  const names = sessionCookieNames(requestUrl);
  // 端末の時計がずれていても同じ長さにするため、日時（Expires）ではなく残りの秒数で渡す
  const maxAge = (expires: Date) =>
    Math.max(0, Math.floor((expires.getTime() - Date.now()) / 1000));
  return [
    setCookie(names.session, token, maxAge(expiresAt), requestUrl),
    setCookie(
      names.refresh,
      refreshToken,
      maxAge(refreshExpiresAt),
      requestUrl,
    ),
  ];
}

/** 2 つのトークンの Cookie を消す `Set-Cookie` の値 */
export function expiredSessionSetCookies(requestUrl: string): string[] {
  const names = sessionCookieNames(requestUrl);
  return [
    setCookie(names.session, "", 0, requestUrl),
    setCookie(names.refresh, "", 0, requestUrl),
  ];
}

function setCookie(
  name: string,
  value: string,
  maxAge: number,
  requestUrl: string,
): string {
  return serialize(name, value, {
    httpOnly: true,
    sameSite: "Lax",
    // 手元の環境（開発サーバー・`wrangler dev`）は http で動くため、Secure を外す。本番では、http で届いた
    // リクエストにも必ず付ける
    secure: process.env.NODE_ENV !== "development" || isHttps(requestUrl),
    path: "/",
    maxAge,
  });
}
