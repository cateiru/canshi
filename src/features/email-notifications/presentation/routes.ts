import type { ServerApp } from "@/server/types";
import { unsubscribePagePath } from "../domain/unsubscribe";
import { unsubscribeByToken } from "./unsubscribe";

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

  // One-Click に対応していないメールアプリは、同じ URL をブラウザで開くため、確かめるページに送る
  app.get("/unsubscribe/:token/one-click", (c) =>
    c.redirect(unsubscribePagePath(c.req.param("token")), 307),
  );
}
