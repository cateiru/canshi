import { NextResponse } from "next/server";
import {
  type AppLoginRequest,
  type AppLoginResult,
  appLoginRedirectUrl,
} from "../domain/appLogin";

/**
 * スマホアプリの戻り先へリダイレクトする。戻り先は URL スキームで、`Response.redirect` は http(s) 以外を
 * 受け付けない環境があるため、ヘッダーを直接組み立てる
 */
export function redirectToApp(
  app: AppLoginRequest,
  result: AppLoginResult,
): NextResponse {
  return new NextResponse(null, {
    status: 302,
    headers: {
      Location: appLoginRedirectUrl(app, result),
      "Cache-Control": "no-store",
    },
  });
}
