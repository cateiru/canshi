import { Hono } from "hono";
import { deferWith } from "@/features/shared/defer";
import { logError } from "@/features/shared/logError";
import { defineApiRoutes } from "@/presentation/api/routes";
import { defineAppearanceRoutes } from "@/presentation/appearance/routes";
import { defineAuthRoutes } from "@/presentation/auth/routes";
import { defineCalendarFeedRoutes } from "@/presentation/calendar-feeds/routes";
import { defineEmailNotificationRoutes } from "@/presentation/email-notifications/routes";
import { handleGraphqlRequest } from "@/presentation/graphql/handler";
import { defineHouseholdRoutes } from "@/presentation/households/routes";
import { defineMediaRoutes } from "@/presentation/media/routes";
import { defineRecordExportRoutes } from "@/presentation/record-exports/routes";
import { isServerOnlyPath } from "./paths";
import type { ServerApp, ServerEnv } from "./types";

/** 画面を返すもの。`src/worker.ts` では、静的なファイル（`./pages.ts`） */
export type PageHandler = {
  fetch(
    request: Request,
    env: Env,
    ctx: ExecutionContext,
  ): Response | Promise<Response>;
};

/**
 * 画面以外の応答（API・写真の配信・ログインなど）を返すサーバー。機能ごとの処理は
 * `src/features/<機能>/presentation/routes.ts` に置き、ここで束ねる。当てはまらないパスは `pages` に渡す。
 * パスを足すときは、`./paths.ts` の `SERVER_PATHS` にも足す
 */
export function createServer(pages: PageHandler): ServerApp {
  const app = new Hono<ServerEnv>();

  app.onError((error, c) => {
    // URL には、招待・カレンダーのトークンが入ることがあるため、実際のパスは残さない
    logError("リクエストの処理に失敗しました", error, {
      method: c.req.method,
    });
    return c.text("Internal Server Error", 500);
  });

  // 前から末尾の `/` を外した URL へ送っているため、同じにする
  app.use(async (c, next) => {
    const url = new URL(c.req.url);
    if (isServerOnlyPath(url.pathname) && url.pathname.endsWith("/")) {
      url.pathname = url.pathname.replace(/\/+$/, "");
      return c.redirect(url.href, 308);
    }
    await next();
  });

  defineAuthRoutes(app);
  defineAppearanceRoutes(app);
  defineMediaRoutes(app);
  defineRecordExportRoutes(app);
  defineHouseholdRoutes(app);
  defineCalendarFeedRoutes(app);
  defineEmailNotificationRoutes(app);

  // Web の画面とスマホアプリから使う GraphQL。GET は、開発環境で GraphiQL を開くときだけ使う
  app.all("/api/app/graphql", (c) =>
    handleGraphqlRequest(c.req.raw, c.env, deferWith(c.executionCtx)),
  );
  defineApiRoutes(app);

  app.notFound((c) =>
    isServerOnlyPath(new URL(c.req.url).pathname)
      ? c.json({ error: "Not Found" }, 404)
      : pages.fetch(c.req.raw, c.env, c.executionCtx as ExecutionContext),
  );
  return app;
}
