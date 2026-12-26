import type { NextRequest } from "next/server";
import { createOidcLoginState } from "@/features/auth/infrastructure/oidc";
import { redirectToAuth0 } from "@/features/auth/presentation/oidcLogin";

export const dynamic = "force-dynamic";

/** `/login` のログインボタンの送信先。Auth0 のログイン画面へリダイレクトする */
export function GET(request: NextRequest) {
  return redirectToAuth0(
    request,
    createOidcLoginState(request.nextUrl.searchParams.get("callbackUrl") ?? ""),
  );
}
