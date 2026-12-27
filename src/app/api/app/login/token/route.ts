import { getCloudflareContext } from "@opennextjs/cloudflare";
import { exchangeAppLoginCode } from "@/features/auth/application/appLogin";
import { parseAppLoginTokenRequest } from "@/features/auth/domain/appLogin";

export const dynamic = "force-dynamic";

const NO_STORE = { "Cache-Control": "no-store" };

function errorResponse(error: string) {
  return Response.json({ error }, { status: 400, headers: NO_STORE });
}

/**
 * スマホアプリが、ログインで受け取ったコードをセッションのトークンと交換する。本文と応答は OAuth 2.0 の
 * トークンエンドポイントと同じ形（本文は `application/x-www-form-urlencoded`）。受け取ったトークンは、
 * GraphQL などに `Authorization: Bearer` で付ける。
 *
 * ログインの前に呼ぶため、送信元の IP アドレスごとに数える（`src/worker.ts` の `limitRequestByIp`）
 */
export async function POST(request: Request) {
  const parsed = parseAppLoginTokenRequest(
    new URLSearchParams(await request.text()),
  );
  if (!parsed.ok) {
    return errorResponse(parsed.error);
  }
  const session = await exchangeAppLoginCode(
    parsed.request,
    request.headers.get("User-Agent"),
    getCloudflareContext().env.DB,
  );
  if (!session) {
    return errorResponse("invalid_grant");
  }
  return Response.json(
    {
      access_token: session.token,
      token_type: "Bearer",
      expires_in: Math.floor((session.expiresAt.getTime() - Date.now()) / 1000),
    },
    { headers: NO_STORE },
  );
}
