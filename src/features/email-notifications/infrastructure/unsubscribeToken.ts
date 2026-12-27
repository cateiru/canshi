import { errors, jwtVerify, SignJWT } from "jose";

/*
 * メールの配信停止の URL に入れるトークン（#916）。ログインしていなくても、どのユーザーのメールを止めるかが
 * 分かるよう、ユーザーの ID を HS256 で署名した JWT にする。
 *
 * 期限は付けない。このトークンでできるのはメールを止めることだけで、古いメールから止められないと、代わりに
 * 迷惑メールとして報告されやすくなる（報告されると、ログインのコードのメールも届かなくなる）
 */

const ALGORITHM = "HS256";

/** 同じ鍵で署名したほかの用途の JWT を受け付けないよう、用途を `aud` に入れて確かめる */
const AUDIENCE = "email-unsubscribe";

/** 鍵の最小の長さ。HS256 の鍵は 256 ビット（32 バイト）以上にする（RFC 7518 の 3.2） */
const MIN_SECRET_LENGTH = 32;

/**
 * 開発環境（`next dev`・`wrangler dev`）で、`EMAIL_UNSUBSCRIBE_SECRET` が未設定のときに使う鍵。
 * VRT（`e2e/app/vrt.spec.ts`）もこの鍵で署名する。本番では使わない
 */
export const DEVELOPMENT_UNSUBSCRIBE_SECRET =
  "canshi-development-email-unsubscribe-secret";

/**
 * 署名に使う鍵。未設定のとき・短すぎるときは null を返す。`process.env.NODE_ENV` はビルド時に
 * 置き換わるため、本番のビルドで開発用の鍵を使うことはない
 */
export function getUnsubscribeSecret(
  env: Pick<Env, "EMAIL_UNSUBSCRIBE_SECRET">,
): string | null {
  const secret = env.EMAIL_UNSUBSCRIBE_SECRET;
  if (!secret && process.env.NODE_ENV === "development") {
    return DEVELOPMENT_UNSUBSCRIBE_SECRET;
  }
  return secret && secret.length >= MIN_SECRET_LENGTH ? secret : null;
}

/** ユーザーのメールを止めるためのトークンを作る */
export function signUnsubscribeToken(
  userId: string,
  secret: string,
): Promise<string> {
  return new SignJWT()
    .setProtectedHeader({ alg: ALGORITHM })
    .setSubject(userId)
    .setAudience(AUDIENCE)
    .setIssuedAt()
    .sign(new TextEncoder().encode(secret));
}

/** トークンの署名を確かめ、メールを止めるユーザーの ID を返す。使えないトークンなら null */
export async function verifyUnsubscribeToken(
  token: string,
  secret: string,
): Promise<string | null> {
  try {
    const { payload } = await jwtVerify(
      token,
      new TextEncoder().encode(secret),
      {
        algorithms: [ALGORITHM],
        audience: AUDIENCE,
        requiredClaims: ["sub"],
      },
    );
    return payload.sub || null;
  } catch (error) {
    if (error instanceof errors.JOSEError) {
      return null;
    }
    throw error;
  }
}
