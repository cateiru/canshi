import { deferWith } from "@/features/shared/defer";
import type { ServerApp } from "@/server/types";
import { respondCalendarFeed } from "./feedResponse";

export function defineCalendarFeedRoutes(app: ServerApp) {
  // カレンダーの購読 URL（`/calendar/<トークン>.ics`）。ログインのセッションではなく URL のトークンで認証する
  app.get("/calendar/:file", (c) =>
    respondCalendarFeed(
      c.req.raw,
      c.req.param("file"),
      c.env,
      deferWith(c.executionCtx),
    ),
  );
}
