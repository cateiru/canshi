import { getCloudflareContext } from "@opennextjs/cloudflare";
import { type NextRequest, NextResponse } from "next/server";
import { reissuedAppearanceCookies } from "@/features/appearance/domain/cookies";
import { isPublicPath } from "@/features/auth/domain/publicPaths";
import { SESSION_COOKIE_NAME } from "@/features/auth/domain/sessionToken";
import { getSessionUser } from "@/features/auth/infrastructure/sessions";
import { readSessionToken } from "@/features/auth/presentation/sessionToken";
import { migratedTourCookies } from "@/features/tour/domain/tourCookie";

// Next.js 16 では `proxy.ts`（Node.js ランタイム固定）が推奨だが、OpenNext の
// Cloudflare 向けビルドでは Node.js ランタイムのミドルウェアが実験的な扱いのため、
// Edge ランタイムで動く `middleware.ts` を使う。
//
// ここでは Cookie（スマホアプリは Authorization ヘッダー）のセッショントークンが D1 の有効なセッションに対応するかだけを確認し、
// 猫ごとの認可はページ・Server Action 側で行う（`src/features/auth/presentation/session.ts`）。
// 家に関係しないページ（ごはん商品など）はページ側でユーザーを確認しないため、
// Cookie があるかどうかだけで通さず、必ず DB のセッションと照合する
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
  if (isPublicPath(pathname)) {
    return NextResponse.next();
  }

  const token = readSessionToken(request.headers);
  if (token && (await getSessionUser(token, getCloudflareContext().env.DB))) {
    return NextResponse.next();
  }

  // API・メディア配信・スマホアプリは、リダイレクト先の HTML を返しても使えないため 401 にする
  const isFromApp = request.headers.has("Authorization");
  const response =
    isFromApp || pathname.startsWith("/api/") || pathname.startsWith("/media/")
      ? NextResponse.json({ error: "Unauthorized" }, { status: 401 })
      : NextResponse.redirect(loginUrl(request, `${pathname}${search}`));
  // 期限切れ・ログアウト済みのセッションの Cookie は残しておいても使えないため消す
  if (token && !isFromApp) {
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
