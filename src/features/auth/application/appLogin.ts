import type { AppLoginRequest, AppLoginTokenRequest } from "../domain/appLogin";
import {
  createAppLoginCode,
  takeAppLoginCode,
} from "../infrastructure/appLoginCodes";
import { createCodeChallenge } from "../infrastructure/oidc";
import { createSession } from "../infrastructure/sessions";
import { findOrCreateLoginUser, type LoginEnv } from "./login";

/*
 * スマホアプリのログイン（ユースケース）。決まりは `../domain/appLogin.ts` を参照
 */

/**
 * 認証済みのメールアドレスのユーザー（いなければ新しく作る）に、アプリへ渡すコードを発行する。
 * セッションはまだ作らない。コードを受け取ったアプリが交換したときに作る
 */
export async function issueAppLoginCode(
  email: string,
  request: AppLoginRequest,
  env: LoginEnv,
): Promise<string> {
  const { user } = await findOrCreateLoginUser(email, env);
  return createAppLoginCode(user.id, request, env.DB);
}

/**
 * コードをセッションのトークンと交換する。コードは、確かめた結果によらず 1 回で使えなくなる。
 * コードが無い・使用済み・期限切れのときと、code_verifier・戻り先が発行したときと合わないときは null
 * （どれだったかは区別しない）
 */
export async function exchangeAppLoginCode(
  { code, codeVerifier, redirectUri }: AppLoginTokenRequest,
  userAgent: string | null,
  d1: D1Database,
): Promise<{ token: string; expiresAt: Date } | null> {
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
