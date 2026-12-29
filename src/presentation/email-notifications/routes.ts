import {
  type UnsubscribeStatus,
  unsubscribePagePath,
} from "@/domain/email-notifications/unsubscribe";
import { isSubscribedToEmail } from "@/infrastructure/email-notifications/queries";
import type { ServerApp } from "@/server/types";
import { readUnsubscribeToken, unsubscribeByToken } from "./unsubscribe";

export function defineEmailNotificationRoutes(app: ServerApp) {
  // メールの `List-Unsubscribe` の URL。メールアプリの「配信停止」を押すと、メールのサービスがここに POST するので、
  // 確かめるページを挟まずに止める（RFC 8058 の One-Click）。Cookie なしで送られ、リダイレクトすると止められないことが
  // あるため、URL のトークンだけで止めて 200 を返す。本文（`List-Unsubscribe=One-Click`）は、この URL の使い道が
  // 1 つだけなので読まない
  app.post("/unsubscribe/:token/one-click", async (c) => {
    const isStopped = await unsubscribeByToken(c.req.param("token"), c.env);
    // URL にトークンを含むため、検索エンジンに載せない
    c.header("X-Robots-Tag", "noindex");
    c.header("Cache-Control", "no-store");
    return isStopped
      ? c.text("メールでの通知を止めました")
      : c.text("このリンクではメールを止められません", 400);
  });

  // 確かめるページが読む。ログインしていなくても、トークンのユーザーのものだけを読める
  app.get("/api/unsubscribe/:token", async (c) => {
    c.header("X-Robots-Tag", "noindex");
    const userId = await readUnsubscribeToken(c.req.param("token"), c.env);
    return userId === null
      ? c.json({ error: "Not Found" }, 404)
      : c.json({
          isSubscribed: await isSubscribedToEmail(userId, c.env.DB),
        } satisfies UnsubscribeStatus);
  });

  // One-Click に対応していないメールアプリは、同じ URL をブラウザで開くため、確かめるページに送る
  app.get("/unsubscribe/:token/one-click", (c) =>
    c.redirect(unsubscribePagePath(c.req.param("token")), 307),
  );
}
