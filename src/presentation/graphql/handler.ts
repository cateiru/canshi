import { isAppUserAgent } from "@/domain/auth/appVersion";
import { normalizeUserAgent } from "@/domain/auth/deviceName";
import { serializeTourCookie } from "@/domain/tour/tourCookie";
import { updateSessionUserAgent } from "@/infrastructure/auth/sessions";
import { isRateLimited } from "@/infrastructure/rate-limits/rateLimiter";
import {
  type RequestSession,
  respondWithSession,
} from "@/presentation/auth/requestSession";
import { expiredSessionSetCookies } from "@/presentation/auth/sessionCookies";
import { rateLimitedHeaders } from "@/presentation/rate-limits/responses";
import type { Defer } from "@/shared/defer";
import { logError } from "@/shared/logError";
import { userActor } from "@/shared/recordActor";
import { originFromHeaders } from "@/shared/requestOrigin";
import type { GraphqlEnv } from "./context";
import { graphqlErrorResponse } from "./errors";
import { isCrossSiteRequest, isJsonRequest } from "./requestGuard";
import { createGraphqlSchema } from "./schema";
import { createGraphqlServer, isGraphiqlEnabled } from "./server";

const server = createGraphqlServer(createGraphqlSchema());

/**
 * GraphQL（`/api/app/graphql`）のリクエストを処理する。Web の画面とスマホアプリの両方から使う。
 *
 * ログインの確認は、クエリの構文解析より前に行う。ほかの場所では確認しないため、
 * ここを通さずに実行してはいけない
 */
export async function handleGraphqlRequest(
  request: Request,
  env: GraphqlEnv,
  defer: Defer,
): Promise<Response> {
  try {
    return await handle(request, env, defer);
  } catch (error) {
    // 読み込みの途中でページを移った・閉じたときも例外になる。サーバーの不具合ではないため、残さない
    if (!request.signal.aborted) {
      logError("GraphQL のリクエストの処理に失敗しました", error);
    }
    return graphqlErrorResponse("INTERNAL_SERVER_ERROR");
  }
}

async function handle(
  request: Request,
  env: GraphqlEnv,
  defer: Defer,
): Promise<Response> {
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

  return respondWithSession(request, env.DB, (session) =>
    session
      ? execute(request, session, env, defer)
      : graphqlErrorResponse("UNAUTHENTICATED", {
          "WWW-Authenticate": "Bearer",
        }),
  );
}

/** ログイン中のユーザーとして、GraphQL を実行する */
async function execute(
  request: Request,
  session: RequestSession,
  env: GraphqlEnv,
  defer: Defer,
): Promise<Response> {
  const { user } = session;
  if (await isRateLimited("app-graphql", { userId: user.id }, { env })) {
    return graphqlErrorResponse("RATE_LIMITED", rateLimitedHeaders());
  }

  await recordAppVersion(request, session, env);

  let isSessionEnded = false;
  const response = await server.fetch(request, {
    user,
    actor: userActor(user),
    session: {
      id: session.id,
      end: () => {
        isSessionEnded = true;
      },
    },
    env,
    defer,
    origin: originFromHeaders(request.headers),
  });
  response.headers.set("Cache-Control", "private, no-store");
  // Cookie でログインしている端末（ブラウザ）をログアウトしたら、ログインしたユーザーごとの Cookie を消す
  if (isSessionEnded && !request.headers.has("Authorization")) {
    for (const cookie of [
      ...expiredSessionSetCookies(request.url),
      serializeTourCookie(null),
    ]) {
      response.headers.append("Set-Cookie", cookie);
    }
  }
  return response;
}

/**
 * スマホアプリが更新されて User-Agent が変わっていたら、セッションに残す。使われている版を知るためだけの
 * ものなので、失敗してもリクエストは続ける
 */
async function recordAppVersion(
  request: Request,
  session: RequestSession,
  env: GraphqlEnv,
): Promise<void> {
  const userAgent = normalizeUserAgent(request.headers.get("User-Agent"));
  if (!isAppUserAgent(userAgent) || userAgent === session.userAgent) {
    return;
  }
  try {
    await updateSessionUserAgent(session.id, userAgent, env.DB);
  } catch (error) {
    logError("スマホアプリの版を残せませんでした", error);
  }
}
