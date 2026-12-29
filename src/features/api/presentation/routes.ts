import { createMiddleware } from "hono/factory";
import type { MediaAsset } from "@/db/schema";
import {
  canOperateHousehold,
  canWriteRecord,
  loadExternalGraphqlAccess,
} from "@/features/external-access/presentation/graphql/access";
import { uploadPending } from "@/features/media/presentation/routes";
import { deferWith } from "@/features/shared/defer";
import type { ServerApp, ServerEnv } from "@/server/types";
import {
  API_GRAPHQL_PATH,
  API_INTROSPECTION_PATH,
  API_MEDIA_UPLOAD_PATH,
  API_SCHEMA_PATH,
} from "../domain/endpoint";
import type { ApiTokenAccess } from "../infrastructure/queries";
import { authenticateApiToken, deferApiAccessLog } from "./authenticate";
import { API_CALLER } from "./caller";
import { graphiqlPage } from "./graphiqlPage";
import {
  apiSchemaIntrospection,
  apiSchemaSdl,
  handleApiGraphqlRequest,
} from "./graphqlHandler";

/** スキーマは誰が読んでも同じため、残してよい */
const PUBLIC_CACHE = { "Cache-Control": "public, max-age=3600" };

/** 外部のプログラムから、API トークンで使う API（`/api/v2`） */
export function defineApiRoutes(app: ServerApp) {
  app.all(API_GRAPHQL_PATH, (c) =>
    c.req.method === "GET" && c.req.header("Accept")?.includes("text/html")
      ? graphiqlPage()
      : handleApiGraphqlRequest(c.req.raw, c.env, deferWith(c.executionCtx)),
  );
  app.get(API_SCHEMA_PATH, (c) => c.text(apiSchemaSdl(), 200, PUBLIC_CACHE));
  app.get(API_INTROSPECTION_PATH, (c) =>
    c.body(apiSchemaIntrospection(), 200, {
      ...PUBLIC_CACHE,
      "Content-Type": "application/json",
    }),
  );
  app.post(API_MEDIA_UPLOAD_PATH, requireUploadToken, (c) =>
    uploadPending(c, toUploadedView),
  );
  // 前の版（REST）。使っていた人が、動かなくなった理由に気づけるようにする
  app.all("/api/v1/*", (c) =>
    c.json(
      {
        error: {
          code: "gone",
          message: `この API は終了しました。GraphQL の API（${API_GRAPHQL_PATH}）を使ってください。使い方は、CANSHI のヘルプの「APIの使い方」にあります`,
        },
      },
      410,
    ),
  );
}

/** ファイルの URL は、CANSHI にログインしていないと開けないため返さない */
function toUploadedView({ id, mimeType, sizeBytes }: MediaAsset) {
  return { id, mimeType, sizeBytes };
}

/** 写真・動画を付けられるものを、1 つでも書き込めるトークンだけを通す */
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
  const { token } = authenticated;
  if (await canAttachMedia(token, c.env.DB)) {
    c.set("user", token.user);
    await next();
  } else {
    c.res = c.json(
      {
        error: `${API_CALLER.name}には、写真・動画を付けられる記録・商品の書き込みが許可されていません。${API_CALLER.howToAllow}`,
      },
      403,
    );
  }
  deferApiAccessLog(
    deferWith(c.executionCtx),
    c.req.raw,
    {
      tokenId: token.id,
      path: API_MEDIA_UPLOAD_PATH,
      status: c.res.status,
      accessedAt,
    },
    c.env.DB,
  );
});

/** 写真・動画を付けられる記録の種類 */
const MEDIA_RECORD_TYPES = [
  "poop",
  "vomit",
  "symptom",
  "hospitalVisit",
  "expense",
  "memo",
] as const;

/** 今、写真・動画を付けて書き込めるものが 1 つでもあるか。家から外された後などは、許可が残っていても数えない */
async function canAttachMedia(
  { user, permissions }: ApiTokenAccess,
  d1: D1Database,
): Promise<boolean> {
  const access = await loadExternalGraphqlAccess(
    user,
    permissions,
    API_CALLER,
    d1,
  );
  return (
    [...access.cats.keys()].some((catId) =>
      MEDIA_RECORD_TYPES.some((type) =>
        canWriteRecord({ access }, catId, type),
      ),
    ) ||
    [...access.householdNames.keys()].some((householdId) =>
      (["foodProduct:create", "foodProduct:update"] as const).some(
        (operation) => canOperateHousehold({ access }, householdId, operation),
      ),
    )
  );
}
