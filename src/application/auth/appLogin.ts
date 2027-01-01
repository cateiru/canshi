import type {
  AppLoginRequest,
  AppLoginTokenRequest,
} from "@/domain/auth/appLogin";
import type { SessionTokens } from "@/domain/auth/sessionToken";
import {
  createAppLoginCode,
  takeAppLoginCode,
} from "@/infrastructure/auth/appLoginCodes";
import { createCodeChallenge } from "@/infrastructure/auth/oidc";
import { createSession, refreshSession } from "@/infrastructure/auth/sessions";
import { findOrCreateLoginUser } from "./login";

/*
 * スマホアプリのログイン（ユースケース）。決まりは `src/domain/auth/appLogin.ts` を参照
 */

/**
 * 認証済みのメールアドレスのユーザー（いなければ新しく作る）に、アプリへ渡すコードを発行する。
 * セッションはまだ作らない。コードを受け取ったアプリが交換したときに作る
 */
export async function issueAppLoginCode(
  email: string,
  request: AppLoginRequest,
  d1: D1Database,
): Promise<string> {
  const { user } = await findOrCreateLoginUser(email, d1);
  return createAppLoginCode(user.id, request, d1);
}

/**
 * コードかリフレッシュトークンを、新しい 2 つのトークンと交換する。コードは、確かめた結果によらず 1 回で使えなくなる。
 * コード・リフレッシュトークンが無い・使用済み・期限切れのときと、code_verifier・戻り先が発行したときと
 * 合わないときは null（どれだったかは区別しない）
 */
export async function exchangeAppLoginToken(
  request: AppLoginTokenRequest,
  userAgent: string | null,
  d1: D1Database,
): Promise<SessionTokens | null> {
  if (request.grantType === "refresh_token") {
    return refreshSession(request.refreshToken, d1);
  }
  const { code, codeVerifier, redirectUri } = request;
  const issued = await takeAppLoginCode(code, d1);
  if (
    !issued ||
    issued.expiresAt <= new Date() ||
    issued.redirectUri !== redirectUri ||
    issued.codeChallenge !== (await createCodeChallenge(codeVerifier))
  ) {
    return null;
  }
  return createSession(issued.userId, { userAgent }, d1);
}
