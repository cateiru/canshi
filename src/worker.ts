import OAuthProvider from "@cloudflare/workers-oauth-provider";
import { withMcpClientId } from "@/features/mcp/infrastructure/clientId";
import {
  D1KvStore,
  purgeExpiredOAuthKvEntries,
} from "@/features/mcp/infrastructure/d1KvStore";
import { purgeOrphanedMcpConnectionUsages } from "@/features/mcp/infrastructure/usages";
import { createCanshiMcpHandler } from "@/features/mcp/presentation/agent";
import {
  MCP_API_ROUTE,
  OAUTH_AUTHORIZE_PATH,
  OAUTH_REGISTER_PATH,
  OAUTH_TOKEN_PATH,
  withMcpAuthorize,
} from "@/features/mcp/presentation/authorize";
import { withMcpRateLimit } from "@/features/mcp/presentation/rateLimit";
import { createWaitingThumbnails } from "@/features/media/application/thumbnails";
import { limitRequestByIp } from "@/features/rate-limits/presentation/requestRateLimit";
import { logError } from "@/features/shared/logError";
import { createServer } from "@/server/app";
import { withDefaultCacheControl } from "@/server/cacheControl";

// `.open-next/worker.js` は `opennextjs-cloudflare build`（`pnpm cf:build` 等）で
// 生成される。ビルド前（`.open-next/` が無いクリーンな環境）は型解決できないため抑制する
// @ts-expect-error
import { default as handler } from "../.open-next/worker.js";

// `wrangler.toml` の `[[workflows]]` の `class_name` はこのモジュール（`main`）からの
// export を指す。Workflow の実体は `src/workflows/notification.ts`・`src/workflows/recordExport.ts` にある
export { NotificationWorkflow } from "@/workflows/notification";
export { RecordExportWorkflow } from "@/workflows/recordExport";

// ChatGPT などの外部 AI エージェント向けの MCP サーバー（`/mcp`）と、その OAuth 2.1
// 認可サーバー。`/mcp`・`/oauth/token`・`/oauth/register`・`/.well-known/oauth-*` は
// ここで処理し、それ以外は API・ログインなどのサーバー（`src/server/app.ts`）に、当てはまるものが
// なければ画面（Next.js）に渡す（`docs/plans/32_mcp_oidc_overview.md` 参照）。
//
// トークンは MCP サーバーの URL（`{オリジン}/mcp`、RFC 8707 の resource）に紐づける。
// 本番・`wrangler dev` などで URL が変わるため、オリジンごとに作る
const oauthProviders = new Map<string, OAuthProvider<Env>>();

/** `wrangler dev` などで使う、http のままにするホスト */
const LOOPBACK_HOSTNAMES = ["localhost", "127.0.0.1", "[::1]"];

/**
 * トークンを紐づける MCP サーバーの URL のオリジン。ライブラリは localhost 以外では https の
 * resource しか受け付けないため、http で届いたリクエストも https のオリジンに揃える
 */
function resourceOrigin(url: URL) {
  return url.protocol === "http:" && !LOOPBACK_HOSTNAMES.includes(url.hostname)
    ? `https://${url.host}`
    : url.origin;
}

function getOAuthProvider(origin: string) {
  let provider = oauthProviders.get(origin);
  if (!provider) {
    provider = new OAuthProvider<Env>({
      apiRoute: MCP_API_ROUTE,
      // 接続ごとの読み取りの範囲を選べるよう、アクセストークンのクライアントの ID を props に入れる。
      // その前に、トークンのユーザーごとにリクエストを数え、超えたら D1 を読み書きする前に断る
      apiHandler: withMcpRateLimit(
        withMcpClientId(createCanshiMcpHandler(MCP_API_ROUTE)),
      ),
      defaultHandler: withMcpAuthorize(createServer(handler)),
      authorizeEndpoint: OAUTH_AUTHORIZE_PATH,
      tokenEndpoint: OAUTH_TOKEN_PATH,
      resourceMetadata: {
        resource: `${origin}${MCP_API_ROUTE}`,
        resource_name: "CANSHI",
      },
      // クライアントの登録は、MCP の 2026-07-28 版で推奨される Client ID Metadata Document
      // （CIMD、クライアントの情報を置いた URL を client_id にする方式）を受け付ける。
      // CIMD に対応していないクライアントのため、Dynamic Client Registration（DCR）も残す。
      // CIMD の文書の取得には `wrangler.toml` の `global_fetch_strictly_public` が要る
      clientIdMetadataDocumentEnabled: true,
      clientRegistrationEndpoint: OAUTH_REGISTER_PATH,
    });
    oauthProviders.set(origin, provider);
  }
  return provider;
}

/** 送信元ごとの数の確認 → OAuth・MCP → API・ログインなど → 画面の順に処理する */
async function handleRequest(
  request: Request,
  env: Env,
  ctx: ExecutionContext,
): Promise<Response> {
  // 未ログインで呼べる OAuth（DCR・トークン・同意画面）とログインは、D1 を読み書きする前に
  // 送信元の IP アドレスごとに数え、短い時間に集中したら断る（#704）
  const limited = await limitRequestByIp(request, env);
  if (limited) {
    return limited;
  }
  // OAuth のクライアント登録・認可・トークンは Workers KV ではなく D1 に保存する。
  // ライブラリは `env.OAUTH_KV` を直接読み書きするため、D1 で実装した KV を渡す
  const envWithOAuthKv: Env & { OAUTH_KV: KVNamespace } = {
    ...env,
    OAUTH_KV: new D1KvStore(env.DB) as unknown as KVNamespace,
  };
  return getOAuthProvider(resourceOrigin(new URL(request.url))).fetch(
    request,
    envWithOAuthKv,
    ctx,
  );
}

export default {
  async fetch(request, env, ctx) {
    return withDefaultCacheControl(await handleRequest(request, env, ctx));
  },
  async scheduled(controller, env, ctx) {
    ctx.waitUntil(
      purgeExpiredOAuthKvEntries(env.DB)
        .catch((error) => {
          logError("期限切れの OAuth のデータの削除に失敗しました", error);
        })
        // 期限切れの grant を消した後に、grant が無くなった接続の記録を消す
        .then(() => purgeOrphanedMcpConnectionUsages(env.DB))
        .catch((error) => {
          logError(
            "AI との接続の利用日時の古い記録の削除に失敗しました",
            error,
          );
        }),
    );
    // アップロードの直後に作れなかったサムネイルを作り直す
    ctx.waitUntil(
      createWaitingThumbnails(env).catch((error) => {
        logError("サムネイルの作り直しに失敗しました", error);
      }),
    );
    // 同じ scheduledTime での重複実行（cron の at-least-once 配信）は
    // 同じ id での2回目の create() が失敗することで自然に防がれる
    ctx.waitUntil(
      env.NOTIFICATION_WORKFLOW.create({
        id: `notification-${controller.scheduledTime}`,
        params: {},
      }).catch((error) => {
        logError("NotificationWorkflow の起動に失敗しました", error);
      }),
    );
  },
} satisfies ExportedHandler<Env>;
