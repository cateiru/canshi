import { deleteCookie, getCookie } from "hono/cookie";
import { createMiddleware } from "hono/factory";
import { SESSION_COOKIE_NAME } from "@/domain/auth/sessionToken";
import type { ServerEnv } from "@/server/types";
import { getRequestUser } from "./sessionToken";

/**
 * ログイン中のユーザーだけを通し、`c.get("user")` で読めるようにする。スマホアプリは `Authorization` ヘッダーで、
 * ブラウザは Cookie でトークンを送る。猫・家ごとの認可は、それぞれの処理で行う
 */
export const requireSession = createMiddleware<ServerEnv>(async (c, next) => {
  const user = await getRequestUser(c.req.raw, c.env.DB);
  if (!user) {
    // 期限切れ・ログアウト済みのセッションの Cookie は、残しておいても使えないため消す。
    // `Authorization` で送ってきたときは、Cookie を見ていないため触れない
    if (
      getCookie(c, SESSION_COOKIE_NAME) &&
      !c.req.raw.headers.has("Authorization")
    ) {
      deleteCookie(c, SESSION_COOKIE_NAME, { path: "/" });
    }
    return c.json({ error: "Unauthorized" }, 401);
  }
  c.set("user", user);
  await next();
});
