/*
 * ログインのトークン（#1220）。端末は、リクエストのたびに送る短命なセッショントークンと、それを作り直すための
 * リフレッシュトークンを持つ。作り直すと両方が新しくなり、期限も延びる
 */

/** セッショントークンの有効期間 */
export const SESSION_TOKEN_MAX_AGE_SECONDS = 24 * 60 * 60;

/** リフレッシュトークンの有効期間。この間に一度も使わなかった端末は、ログインし直す */
export const REFRESH_TOKEN_MAX_AGE_SECONDS = 7 * 24 * 60 * 60;

/**
 * 作り直した後も、1 つ前のリフレッシュトークンを受け付ける時間。同時に送られたリクエストや、通信が途切れて
 * 新しいトークンを受け取れなかった端末を、ログアウトさせないため
 */
export const REFRESH_RETRY_SECONDS = 5 * 60;

/** セッショントークンと、それを作り直すためのリフレッシュトークン */
export type SessionTokens = {
  token: string;
  expiresAt: Date;
  refreshToken: string;
  refreshExpiresAt: Date;
};

const encoder = new TextEncoder();

/**
 * 推測できないトークン（32 バイトの乱数を base64url にしたもの）を作る。
 */
export function generateSessionToken(): string {
  return toBase64Url(crypto.getRandomValues(new Uint8Array(32)));
}

/**
 * DB に保存するトークンのハッシュ（SHA-256 の 16 進文字列）。DB には
 * トークンそのものを保存せず、DB が漏れても Cookie を偽造できないようにする
 */
export async function hashSessionToken(token: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", encoder.encode(token));
  return Array.from(new Uint8Array(digest), (byte) =>
    byte.toString(16).padStart(2, "0"),
  ).join("");
}

/**
 * リフレッシュトークンから、次の 2 つのトークンを求める（HMAC-SHA256）。
 *
 * 新しい乱数にせずに求めるのは、同じリフレッシュトークンが何度送られても、同じ結果を返せるようにするため。
 * DB にはハッシュしかなく、前に返したトークンを読み出すことはできない。`salt` は作り直すたびに変わる乱数で、
 * DB にだけ持つ。リフレッシュトークンと `salt` のどちらかだけでは、次のトークンは求められない
 */
export async function deriveNextTokens(
  refreshToken: string,
  salt: string,
): Promise<{ token: string; refreshToken: string }> {
  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode(refreshToken),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const derive = async (purpose: "session" | "refresh") =>
    toBase64Url(
      new Uint8Array(
        await crypto.subtle.sign(
          "HMAC",
          key,
          encoder.encode(`${purpose}:${salt}`),
        ),
      ),
    );
  return {
    token: await derive("session"),
    refreshToken: await derive("refresh"),
  };
}

/** `issuedAt` に作ったトークンの期限 */
export function sessionTokenExpiry(issuedAt: Date) {
  const after = (seconds: number) =>
    new Date(issuedAt.getTime() + seconds * 1000);
  return {
    expiresAt: after(SESSION_TOKEN_MAX_AGE_SECONDS),
    refreshExpiresAt: after(REFRESH_TOKEN_MAX_AGE_SECONDS),
  };
}

function toBase64Url(bytes: Uint8Array): string {
  return btoa(String.fromCharCode(...bytes))
    .replaceAll("+", "-")
    .replaceAll("/", "_")
    .replace(/=+$/, "");
}
