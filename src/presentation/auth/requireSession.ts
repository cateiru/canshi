import { createMiddleware } from "hono/factory";
import type { ServerEnv } from "@/server/types";
import { authenticateRequest, withSetCookies } from "./requestSession";

/**
 * ログイン中のユーザーだけを通し、`c.get("user")` で読めるようにする。スマホアプリは `Authorization` ヘッダーで、
 * ブラウザは Cookie でトークンを送る。猫・家ごとの認可は、それぞれの処理で行う。
 *
 * 断るときも、使えない Cookie は消さない。ほかのリクエストでトークンを作り直した・ログインした後に、
 * 前の Cookie で送ったリクエストの応答が遅れて届くと、新しい Cookie を消してしまうため。残った Cookie は期限で消える
 */
export const requireSession = createMiddleware<ServerEnv>(async (c, next) => {
  const { session, setCookies } = await authenticateRequest(
    c.req.raw,
    c.env.DB,
  );
  if (!session) {
    return c.json({ error: "Unauthorized" }, 401);
  }
  c.set("user", session.user);
  await next();
  const response = withSetCookies(c.res, setCookies);
  // Hono は応答を置き換えるときに前の応答の `Set-Cookie` で上書きするため、先に空にする
  c.res = undefined;
  c.res = response;
});
