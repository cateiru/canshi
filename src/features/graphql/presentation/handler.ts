import { serialize } from "hono/utils/cookie";
import { isAppUserAgent } from "@/features/auth/domain/appVersion";
import { normalizeUserAgent } from "@/features/auth/domain/deviceName";
import {
  SESSION_COOKIE_NAME,
  sessionCookieOptions,
} from "@/features/auth/domain/sessionToken";
import {
  getSession,
  updateSessionUserAgent,
} from "@/features/auth/infrastructure/sessions";
import { readSessionToken } from "@/features/auth/presentation/sessionToken";
import { isRateLimited } from "@/features/rate-limits/infrastructure/rateLimiter";
import { rateLimitedHeaders } from "@/features/rate-limits/presentation/responses";
import type { Defer } from "@/features/shared/defer";
import { logError } from "@/features/shared/logError";
import { userActor } from "@/features/shared/recordActor";
import { originFromHeaders } from "@/features/shared/requestOrigin";
import { TOUR_COOKIE_NAME } from "@/features/tour/domain/tourCookie";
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

  const token = readSessionToken(request.headers);
  const session = token ? await getSession(token, env.DB) : null;
  if (!token || !session) {
    return graphqlErrorResponse("UNAUTHENTICATED", {
      "WWW-Authenticate": "Bearer",
    });
  }
  const { user } = session;
  if (await isRateLimited("app-graphql", { userId: user.id }, { env })) {
    return graphqlErrorResponse("RATE_LIMITED", rateLimitedHeaders());
  }

  await recordAppVersion(request, token, session.userAgent, env);

  let isSessionEnded = false;
  const response = await server.fetch(request, {
    user,
    actor: userActor(user),
    session: {
      token,
      end: () => {
        isSessionEnded = true;
      },
    },
    access: null,
    env,
    defer,
    origin: originFromHeaders(request.headers),
  });
  response.headers.set("Cache-Control", "private, no-store");
  // Cookie でログインしている端末（ブラウザ）をログアウトしたら、ログインしたユーザーごとの Cookie を消す
  if (isSessionEnded && !request.headers.has("Authorization")) {
    for (const name of [SESSION_COOKIE_NAME, TOUR_COOKIE_NAME]) {
      response.headers.append("Set-Cookie", expiredCookie(name));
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
  token: string,
  savedUserAgent: string | null,
  env: GraphqlEnv,
): Promise<void> {
  const userAgent = normalizeUserAgent(request.headers.get("User-Agent"));
  if (!isAppUserAgent(userAgent) || userAgent === savedUserAgent) {
    return;
  }
  try {
    await updateSessionUserAgent(token, userAgent, env.DB);
  } catch (error) {
    logError("スマホアプリの版を残せませんでした", error);
  }
}

/** Cookie を消す `Set-Cookie` の値。期限を過去にする */
function expiredCookie(name: string): string {
  const { httpOnly, secure, path, expires } = sessionCookieOptions(new Date(0));
  return serialize(name, "", {
    httpOnly,
    secure,
    path,
    expires,
    sameSite: "Lax",
  });
}
