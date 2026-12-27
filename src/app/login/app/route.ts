import { getCloudflareContext } from "@opennextjs/cloudflare";
import { type NextRequest, NextResponse } from "next/server";
import { parseAppLoginRequest } from "@/features/auth/domain/appLogin";
import { withCallbackUrl } from "@/features/auth/domain/callbackUrl";
import { createAppLoginCode } from "@/features/auth/infrastructure/appLoginCodes";
import { isDevelopmentLoginEnabled } from "@/features/auth/infrastructure/developmentLogin";
import { createOidcLoginState } from "@/features/auth/infrastructure/oidc";
import { redirectToApp } from "@/features/auth/presentation/appLoginResponse";
import { redirectToAuth0 } from "@/features/auth/presentation/oidcLogin";
import { getCurrentUser } from "@/features/auth/presentation/session";

export const dynamic = "force-dynamic";

/**
 * スマホアプリが端末のブラウザで開く、ログインの入り口。Auth0 でログインすると `/login/callback` が、
 * アプリの戻り先に 1 回限りのコードを渡す。引数は `src/features/auth/domain/appLogin.ts` を参照
 */
export async function GET(request: NextRequest): Promise<NextResponse> {
  const { pathname, search, searchParams, origin } = request.nextUrl;
  const app = parseAppLoginRequest(searchParams);
  if (!app) {
    // 戻り先が登録したものか分からないため、アプリには戻さずにここで断る
    return new NextResponse(
      "ログインを始められませんでした。アプリを最新の版にしてから、もう一度お試しください",
      {
        status: 400,
        headers: { "Content-Type": "text/plain; charset=utf-8" },
      },
    );
  }
  // 開発用のログインの環境（`next dev`・Worker Previews）では Auth0 を通せないため、
  // Web の開発用のログインを済ませたユーザーでコードを渡す
  const { env } = getCloudflareContext();
  if (isDevelopmentLoginEnabled(env)) {
    const user = await getCurrentUser();
    return user
      ? redirectToApp(app, {
          code: await createAppLoginCode(user.id, app, env.DB),
        })
      : NextResponse.redirect(
          new URL(withCallbackUrl("/login", `${pathname}${search}`), origin),
        );
  }
  return redirectToAuth0(request, createOidcLoginState("", app));
}
