import { getCloudflareContext } from "@opennextjs/cloudflare";
import { type NextRequest, NextResponse } from "next/server";
import {
  LOGIN_METHOD_PARAM,
  parseLoginMethod,
} from "@/features/auth/domain/loginMethod";
import {
  buildAuthorizationUrl,
  createOidcLoginState,
  encodeOidcLoginState,
  getOidcDiscoveryDocument,
  OIDC_CALLBACK_PATH,
  OIDC_STATE_COOKIE_NAME,
  OIDC_STATE_MAX_AGE_SECONDS,
  requireOidcConfig,
} from "@/features/auth/infrastructure/oidc";

export const dynamic = "force-dynamic";

/**
 * `/login` のログインボタンの送信先。state・nonce・PKCE の値を Cookie に保存し、
 * Auth0 の認可エンドポイントへリダイレクトする。`?method=email-code` なら、メールに届くコードでの
 * ログインを直接開く（`src/features/auth/domain/loginMethod.ts`）。
 * Auth0 でログインすると `/login/callback` に戻る
 */
export async function GET(request: NextRequest) {
  const { env } = getCloudflareContext();
  const config = requireOidcConfig(env);
  const discovery = await getOidcDiscoveryDocument(config.discoveryUrl);

  const loginState = createOidcLoginState(
    request.nextUrl.searchParams.get("callbackUrl") ?? "",
  );
  const authorizationUrl = await buildAuthorizationUrl({
    authorizationEndpoint: discovery.authorization_endpoint,
    clientId: config.clientId,
    redirectUri: new URL(OIDC_CALLBACK_PATH, request.nextUrl.origin).href,
    loginState,
    method: parseLoginMethod(
      request.nextUrl.searchParams.get(LOGIN_METHOD_PARAM),
    ),
  });

  const response = NextResponse.redirect(authorizationUrl);
  response.cookies.set(
    OIDC_STATE_COOKIE_NAME,
    encodeOidcLoginState(loginState),
    {
      httpOnly: true,
      // Auth0 からの戻り（別サイトからのトップレベルの GET）でも Cookie を送るため Lax にする
      sameSite: "lax",
      secure: process.env.NODE_ENV !== "development",
      path: OIDC_CALLBACK_PATH,
      maxAge: OIDC_STATE_MAX_AGE_SECONDS,
    },
  );
  return response;
}
