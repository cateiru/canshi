import {
  APP_LOGIN_PATH,
  APP_LOGIN_TOKEN_PATH,
} from "@/features/auth/domain/appLogin";
import { OIDC_CALLBACK_PATH } from "@/features/auth/infrastructure/oidc";
import {
  OAUTH_AUTHORIZE_PATH,
  OAUTH_CONSENT_PATH,
  OAUTH_REGISTER_PATH,
  OAUTH_TOKEN_PATH,
} from "@/features/mcp/presentation/paths";
import {
  RATE_LIMITED_MESSAGE,
  type RateLimitScope,
} from "../domain/rateLimitPolicy";
import {
  isRateLimited,
  type RateLimitEnv,
} from "../infrastructure/rateLimiter";
import { rateLimitedHeaders } from "./responses";

/** `/login` のログインボタンの送信先（`src/features/auth/presentation/routes.ts`） */
const LOGIN_START_PATH = "/login/start";

/**
 * 未ログインで呼べる経路のうち、送信元の IP アドレスごとに数えるもの。
 * OAuth のクライアント（AI のサービス・スマホアプリ）が呼ぶものは、OAuth のエラーの形（JSON）で断る
 */
function scopeForRequest(
  request: Request,
): { scope: RateLimitScope; format: "oauth" | "text" } | null {
  const { pathname } = new URL(request.url);
  switch (pathname) {
    case OAUTH_REGISTER_PATH:
      // 登録（POST）だけを数える。それ以外のメソッドはライブラリがすぐに断る
      return request.method === "POST"
        ? { scope: "oauth-register", format: "oauth" }
        : null;
    case OAUTH_TOKEN_PATH:
      return { scope: "oauth-token", format: "oauth" };
    case OAUTH_AUTHORIZE_PATH:
      return { scope: "oauth-authorize", format: "text" };
    case OAUTH_CONSENT_PATH:
      return { scope: "oauth-consent", format: "text" };
    case LOGIN_START_PATH:
    case APP_LOGIN_PATH:
    case OIDC_CALLBACK_PATH:
      return { scope: "login", format: "text" };
    case APP_LOGIN_TOKEN_PATH:
      return { scope: "app-login-token", format: "oauth" };
    default:
      return null;
  }
}

/**
 * `src/worker.ts` で、OAuth（DCR・トークン・同意画面）とログインのリクエストを、
 * `OAuthProvider`・`src/server/app.ts` に渡す前に数える。制限したときは 429 の応答を、それ以外は null を返す。
 *
 * これらは未ログインで呼べるため、送信元の IP アドレス（Cloudflare が付ける `CF-Connecting-IP`。
 * クライアントが送った値は上書きされる）ごとに数える。`next dev` は `src/worker.ts` を通らないため数えない
 */
export async function limitRequestByIp(
  request: Request,
  env: RateLimitEnv,
): Promise<Response | null> {
  const target = scopeForRequest(request);
  if (!target) {
    return null;
  }
  const ip = request.headers.get("CF-Connecting-IP");
  if (!(await isRateLimited(target.scope, { ip }, { env }))) {
    return null;
  }
  const headers = rateLimitedHeaders();
  if (target.format === "oauth") {
    return Response.json(
      { error: "rate_limited", error_description: RATE_LIMITED_MESSAGE },
      { status: 429, headers },
    );
  }
  return new Response(RATE_LIMITED_MESSAGE, {
    status: 429,
    headers: { ...headers, "Content-Type": "text/plain; charset=utf-8" },
  });
}
