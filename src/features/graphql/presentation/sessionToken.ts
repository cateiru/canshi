import { parse } from "hono/utils/cookie";
import { SESSION_COOKIE_NAME } from "@/features/auth/domain/sessionToken";

/**
 * リクエストのセッショントークン。スマホアプリは `Authorization: Bearer <トークン>` で、ブラウザは Cookie で送る。
 * `Authorization` があるときは、形が正しくなくても Cookie を見ない（送る側が使うつもりのない Cookie で通さないため）
 */
export function readSessionToken(headers: Headers): string | null {
  const authorization = headers.get("Authorization");
  if (authorization !== null) {
    return /^Bearer +(\S+)$/i.exec(authorization.trim())?.[1] ?? null;
  }
  const cookie = headers.get("Cookie");
  return cookie
    ? (parse(cookie, SESSION_COOKIE_NAME)[SESSION_COOKIE_NAME] ?? null)
    : null;
}
