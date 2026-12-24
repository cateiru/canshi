import { getSessionUser } from "@/features/auth/infrastructure/sessions";
import { isRateLimited } from "@/features/rate-limits/infrastructure/rateLimiter";
import { rateLimitedHeaders } from "@/features/rate-limits/presentation/responses";
import { logError } from "@/features/shared/logError";
import type { GraphqlEnv } from "./context";
import { graphqlErrorResponse } from "./errors";
import { isCrossSiteRequest, isJsonRequest } from "./requestGuard";
import { createGraphqlSchema } from "./schema";
import { createGraphqlServer, isGraphiqlEnabled } from "./server";
import { readSessionToken } from "./sessionToken";

const server = createGraphqlServer(createGraphqlSchema());

/**
 * GraphQL（`/api/app/graphql`）のリクエストを処理する。Web の画面とスマホアプリの両方から使う。
 *
 * ログインの確認は、クエリの構文解析より前に行う。middleware では確認しない
 * （`src/features/auth/domain/publicPaths.ts`）ため、ここを通さずに実行してはいけない
 */
export async function handleGraphqlRequest(
  request: Request,
  env: GraphqlEnv,
): Promise<Response> {
  try {
    return await handle(request, env);
  } catch (error) {
    // 読み込みの途中でページを移った・閉じたときも例外になる。サーバーの不具合ではないため、残さない
    if (!request.signal.aborted) {
      logError("GraphQL のリクエストの処理に失敗しました", error);
    }
    return graphqlErrorResponse("INTERNAL_SERVER_ERROR");
  }
}

async function handle(request: Request, env: GraphqlEnv): Promise<Response> {
  // クエリは POST だけで受け付ける。GET を通すのは GraphiQL を開くため
  const isGraphiqlPage = isGraphiqlEnabled && request.method === "GET";
  if (!isGraphiqlPage) {
    if (request.method !== "POST") {
      return graphqlErrorResponse("METHOD_NOT_ALLOWED", { Allow: "POST" });
    }
    if (isCrossSiteRequest(request)) {
      return graphqlErrorResponse("FORBIDDEN");
    }
    if (!isJsonRequest(request.headers)) {
      return graphqlErrorResponse("UNSUPPORTED_MEDIA_TYPE");
    }
  }

  const token = readSessionToken(request.headers);
  const user = token ? await getSessionUser(token, env.DB) : null;
  if (!user) {
    return graphqlErrorResponse("UNAUTHENTICATED", {
      "WWW-Authenticate": "Bearer",
    });
  }
  if (await isRateLimited("app-graphql", { userId: user.id }, { env })) {
    return graphqlErrorResponse("RATE_LIMITED", rateLimitedHeaders());
  }

  const response = await server.fetch(request, { user, env });
  response.headers.set("Cache-Control", "private, no-store");
  return response;
}
