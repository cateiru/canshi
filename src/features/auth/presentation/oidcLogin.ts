import { getCloudflareContext } from "@opennextjs/cloudflare";
import { type NextRequest, NextResponse } from "next/server";
import {
  buildAuthorizationUrl,
  encodeOidcLoginState,
  getOidcDiscoveryDocument,
  OIDC_CALLBACK_PATH,
  OIDC_STATE_MAX_AGE_SECONDS,
  type OidcLoginState,
  oidcStateCookieName,
  requireOidcConfig,
} from "../infrastructure/oidc";

/**
 * state・nonce・PKCE の値を Cookie に保存し、Auth0 の認可エンドポイント（メールに届くコードでの
 * ログイン・新規登録の画面）へリダイレクトする。Auth0 でログインすると `/login/callback` に戻る
 */
export async function redirectToAuth0(
  request: NextRequest,
  loginState: OidcLoginState,
): Promise<NextResponse> {
  const config = requireOidcConfig(getCloudflareContext().env);
  const discovery = await getOidcDiscoveryDocument(config.discoveryUrl);
  const authorizationUrl = await buildAuthorizationUrl({
    authorizationEndpoint: discovery.authorization_endpoint,
    clientId: config.clientId,
    redirectUri: new URL(OIDC_CALLBACK_PATH, request.nextUrl.origin).href,
    loginState,
  });

  const response = NextResponse.redirect(authorizationUrl);
  response.cookies.set(
    oidcStateCookieName(loginState),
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
