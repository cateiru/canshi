import { eq, lte } from "drizzle-orm";
import { getDb } from "@/db/client";
import { type AppLoginCode, appLoginCodes } from "@/db/schema";
import {
  APP_LOGIN_CODE_MAX_AGE_SECONDS,
  type AppLoginRequest,
} from "@/domain/auth/appLogin";
import {
  generateSessionToken,
  hashSessionToken,
} from "@/domain/auth/sessionToken";

/** ユーザーのコードを作り、アプリに渡す値を返す。ついでに、使われないまま期限を過ぎたコードを消す */
export async function createAppLoginCode(
  userId: string,
  { codeChallenge, redirectUri }: AppLoginRequest,
  d1: D1Database,
): Promise<string> {
  const db = getDb(d1);
  const code = generateSessionToken();
  const now = new Date();
  await db.batch([
    db.delete(appLoginCodes).where(lte(appLoginCodes.expiresAt, now)),
    db.insert(appLoginCodes).values({
      codeHash: await hashSessionToken(code),
      userId,
      codeChallenge,
      redirectUri,
      expiresAt: new Date(
        now.getTime() + APP_LOGIN_CODE_MAX_AGE_SECONDS * 1000,
      ),
    }),
  ]);
  return code;
}

/**
 * コードの行を消して返す。無い（使用済み・でたらめな値）なら null。
 * 読んでから消すと、同時に送られた 2 つのリクエストの両方が通るため、1 つの文で行う。
 * 期限・PKCE は確かめないため、呼び出し元で確かめること
 */
export async function takeAppLoginCode(
  code: string,
  d1: D1Database,
): Promise<AppLoginCode | null> {
  const [row] = await getDb(d1)
    .delete(appLoginCodes)
    .where(eq(appLoginCodes.codeHash, await hashSessionToken(code)))
    .returning();
  return row ?? null;
}
