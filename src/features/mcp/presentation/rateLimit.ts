import { RATE_LIMITED_MESSAGE } from "@/features/rate-limits/domain/rateLimitPolicy";
import { isRateLimited } from "@/features/rate-limits/infrastructure/rateLimiter";
import { rateLimitedHeaders } from "@/features/rate-limits/presentation/responses";
import { getUserIdFromProps, type McpProps } from "../domain/props";

/** JSON-RPC の、サーバーが決めるエラーの番号（-32000〜-32099）のうち、制限に使うもの */
const RATE_LIMITED_JSON_RPC_CODE = -32000;

/**
 * `OAuthProvider` の `apiHandler`（`/mcp`）に渡す前に、AI との接続のリクエストを、トークンの
 * ユーザーごとに数える（`src/features/rate-limits/domain/rateLimitPolicy.ts`）。超えたときは、
 * D1 を読み書きする前（接続の確認・利用日時の記録・ツールの実行）に 429 で断る。
 * 本文は、MCP のクライアントが読めるよう JSON-RPC のエラーの形にする。
 * ユーザーの分からないトークンは数えず、そのまま渡す（ツールが断る）
 */
export function withMcpRateLimit(apiHandler: {
  fetch(
    request: Request,
    env: Env,
    ctx: ExecutionContext,
  ): Response | Promise<Response>;
}): { fetch: ExportedHandlerFetchHandler<Env> } {
  return {
    async fetch(request, env, ctx) {
      const userId = getUserIdFromProps(ctx.props as McpProps | undefined);
      if (userId && (await isRateLimited("mcp", { userId }, { env }))) {
        return Response.json(
          {
            jsonrpc: "2.0",
            error: {
              code: RATE_LIMITED_JSON_RPC_CODE,
              message: RATE_LIMITED_MESSAGE,
            },
            id: null,
          },
          { status: 429, headers: rateLimitedHeaders() },
        );
      }
      return apiHandler.fetch(request, env, ctx);
    },
  };
}
