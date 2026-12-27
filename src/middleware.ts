import { getCloudflareContext } from "@opennextjs/cloudflare";
import { type NextRequest, NextResponse } from "next/server";
import { reissuedAppearanceCookies } from "@/features/appearance/domain/cookies";
import { isPublicPath } from "@/features/auth/domain/publicPaths";
import { SESSION_COOKIE_NAME } from "@/features/auth/domain/sessionToken";
import { getSessionUser } from "@/features/auth/infrastructure/sessions";
import { readSessionToken } from "@/features/auth/presentation/sessionToken";
import { migratedTourCookies } from "@/features/tour/domain/tourCookie";
import { isServerOnlyPath } from "@/server/paths";

// Next.js 16 では `proxy.ts`（Node.js ランタイム固定）が推奨だが、OpenNext の
// Cloudflare 向けビルドでは Node.js ランタイムのミドルウェアが実験的な扱いのため、
// Edge ランタイムで動く `middleware.ts` を使う。
//
// ここでは、画面を開いたブラウザがログインしているかだけを確かめ、していなければログイン画面へ送る。
// 画面のデータの認可は GraphQL で、API・写真の配信などの認証は `src/server/app.ts` の処理の中で行う
export default async function middleware(request: NextRequest) {
  const response = await checkSession(request);
  // ページを開いたときだけ、見た目の設定・ガイドの Cookie を付け直す。ほかの通信でも付けると、応答を待つあいだに
  // ブラウザで変えたものを、古い値に戻すことがある
  if (request.headers.get("Accept")?.includes("text/html")) {
    const read = (name: string) => request.cookies.get(name)?.value;
    for (const cookie of [
      ...reissuedAppearanceCookies(read),
      ...migratedTourCookies(read),
    ]) {
      response.headers.append("Set-Cookie", cookie);
    }
  }
  return response;
}

async function checkSession(request: NextRequest): Promise<NextResponse> {
  const { pathname, search } = request.nextUrl;
  // `isServerOnlyPath` は `next dev` でだけ届く。ログインは `src/server/app.ts` の処理の中で確かめる
  if (isServerOnlyPath(pathname) || isPublicPath(pathname)) {
    return NextResponse.next();
  }

  const token = readSessionToken(request.headers);
  if (token && (await getSessionUser(token, getCloudflareContext().env.DB))) {
    return NextResponse.next();
  }

  const response = NextResponse.redirect(
    loginUrl(request, `${pathname}${search}`),
  );
  // 期限切れ・ログアウト済みのセッションの Cookie は残しておいても使えないため消す
  if (token) {
    response.cookies.delete(SESSION_COOKIE_NAME);
  }
  return response;
}

function loginUrl(request: NextRequest, callbackUrl: string) {
  const url = new URL("/login", request.nextUrl.origin);
  url.searchParams.set("callbackUrl", callbackUrl);
  return url;
}

export const config = {
  // ビルド成果物（`/_next/`）は対象外にする
  matcher: ["/((?!_next/).*)"],
};
