import { createMiddleware } from "hono/factory";
import type { MediaAsset } from "@/db/schema";
import { uploadPending } from "@/features/media/presentation/routes";
import { deferWith } from "@/features/shared/defer";
import type { ServerApp, ServerEnv } from "@/server/types";
import {
  API_GRAPHQL_PATH,
  API_MEDIA_UPLOAD_PATH,
  API_SCHEMA_PATH,
} from "../domain/endpoint";
import { authenticateApiToken, deferApiAccessLog } from "./authenticate";
import { apiSchemaSdl, handleApiGraphqlRequest } from "./graphqlHandler";
import { WRITE_NOT_ALLOWED_MESSAGE } from "./messages";

/** 外部のプログラムから、API トークンで使う API（`/api/v2`） */
export function defineApiRoutes(app: ServerApp) {
  app.all(API_GRAPHQL_PATH, (c) =>
    handleApiGraphqlRequest(c.req.raw, c.env, deferWith(c.executionCtx)),
  );
  app.get(API_SCHEMA_PATH, (c) =>
    c.text(apiSchemaSdl(), 200, { "Cache-Control": "public, max-age=3600" }),
  );
  app.post(API_MEDIA_UPLOAD_PATH, requireUploadToken, (c) =>
    uploadPending(c, toUploadedView),
  );
}

/** ファイルの URL は、CANSHI にログインしていないと開けないため返さない */
function toUploadedView({ id, mimeType, sizeBytes }: MediaAsset) {
  return { id, mimeType, sizeBytes };
}

/** 書き込みを許可したトークンだけを通す */
const requireUploadToken = createMiddleware<ServerEnv>(async (c, next) => {
  const accessedAt = new Date();
  const authenticated = await authenticateApiToken(
    c.req.raw.headers,
    c.env,
    accessedAt,
  );
  if ("rejection" in authenticated) {
    const { code, headers, message } = authenticated.rejection;
    return c.json(
      { error: message },
      code === "RATE_LIMITED" ? 429 : 401,
      headers,
    );
  }
  const { id, user, canWrite } = authenticated.caller;
  if (canWrite) {
    c.set("user", user);
    await next();
  } else {
    c.res = c.json({ error: WRITE_NOT_ALLOWED_MESSAGE }, 403);
  }
  deferApiAccessLog(
    deferWith(c.executionCtx),
    c.req.raw,
    {
      tokenId: id,
      path: API_MEDIA_UPLOAD_PATH,
      status: c.res.status,
      accessedAt,
    },
    c.env.DB,
  );
});
