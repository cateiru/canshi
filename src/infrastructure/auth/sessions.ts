import { and, desc, eq, gt, isNull, lte, sql } from "drizzle-orm";
import { getDb } from "@/db/client";
import { loginSessions, users } from "@/db/schema";
import { normalizeUserAgent } from "@/domain/auth/deviceName";
import {
  deriveNextTokens,
  generateSessionToken,
  hashSessionToken,
  REFRESH_RETRY_SECONDS,
  type SessionTokens,
  sessionTokenExpiry,
} from "@/domain/auth/sessionToken";

/**
 * ユーザーの端末のログインを作り、その ID と、端末に渡すトークンを返す。
 * ログインしたブラウザの User-Agent は端末一覧の表示用に保存する。
 * ついでに、そのユーザーの期限切れのログインを削除する
 */
export async function createSession(
  userId: string,
  { userAgent }: { userAgent?: string | null } = {},
  d1: D1Database,
): Promise<SessionTokens & { id: string }> {
  const db = getDb(d1);
  const now = new Date();
  const tokens: SessionTokens = {
    token: generateSessionToken(),
    refreshToken: generateSessionToken(),
    ...sessionTokenExpiry(now),
  };

  await db
    .delete(loginSessions)
    .where(
      and(
        eq(loginSessions.userId, userId),
        lte(loginSessions.refreshExpiresAt, now),
      ),
    );
  const [{ id }] = await db
    .insert(loginSessions)
    .values({
      userId,
      userAgent: normalizeUserAgent(userAgent),
      ...(await tokenColumns(tokens)),
      refreshedAt: now,
    })
    .returning({ id: loginSessions.id });
  return { ...tokens, id };
}

/**
 * リフレッシュトークンで、2 つのトークンを作り直す。使えない・期限切れのトークンでは null。
 *
 * 同じトークンが続けて送られたとき（同時に送られたリクエスト、通信が途切れて応答を受け取れなかった端末）は、
 * `REFRESH_RETRY_SECONDS` の間、最初に作り直したものと同じトークンを返す。それを過ぎてから 1 つ前のトークンが
 * 送られてきたら、盗まれたトークンを本人と別の人の両方が使っているとみなし、そのログインを削除する
 * （RFC 9700 の 4.14.2）。どちらが本人かは区別できないため、両方をログアウトさせる
 */
export async function refreshSession(
  refreshToken: string,
  d1: D1Database,
): Promise<SessionTokens | null> {
  const db = getDb(d1);
  const now = new Date();
  const refreshTokenHash = await hashSessionToken(refreshToken);
  const salt = generateSessionToken();
  const next: SessionTokens = {
    ...(await deriveNextTokens(refreshToken, salt)),
    ...sessionTokenExpiry(now),
  };

  // 同時に送られても、作り直すのは 1 つだけにする
  const refreshed = await db
    .update(loginSessions)
    .set({
      ...(await tokenColumns(next)),
      previousRefreshTokenHash: refreshTokenHash,
      refreshSalt: salt,
      refreshedAt: now,
    })
    .where(
      and(
        eq(loginSessions.refreshTokenHash, refreshTokenHash),
        gt(loginSessions.refreshExpiresAt, now),
      ),
    )
    .returning({ id: loginSessions.id });
  if (refreshed.length > 0) {
    return next;
  }

  const isPrevious = eq(
    loginSessions.previousRefreshTokenHash,
    refreshTokenHash,
  );
  const [row] = await db.select().from(loginSessions).where(isPrevious);
  if (!row?.refreshSalt) {
    return null;
  }
  const retryUntil = row.refreshedAt.getTime() + REFRESH_RETRY_SECONDS * 1000;
  if (retryUntil <= now.getTime()) {
    await db.delete(loginSessions).where(isPrevious);
    return null;
  }
  return {
    ...(await deriveNextTokens(refreshToken, row.refreshSalt)),
    expiresAt: row.sessionExpiresAt,
    refreshExpiresAt: row.refreshExpiresAt,
  };
}

/** トークンのハッシュと期限の列 */
async function tokenColumns(tokens: SessionTokens) {
  return {
    sessionTokenHash: await hashSessionToken(tokens.token),
    sessionExpiresAt: tokens.expiresAt,
    refreshTokenHash: await hashSessionToken(tokens.refreshToken),
    refreshExpiresAt: tokens.refreshExpiresAt,
  };
}

/**
 * セッショントークンに対応するログインの ID・ユーザーと、保存してある User-Agent を返す。存在しない・期限切れの
 * トークンや、ユーザーが削除されている場合は null。
 *
 * アカウントの削除と同時に作られたログインも、使えないようにする（`users.deleted_at`）。
 */
export async function getSession(token: string, d1: D1Database) {
  const db = getDb(d1);
  const [row] = await db
    .select({
      id: loginSessions.id,
      user: users,
      userAgent: loginSessions.userAgent,
    })
    .from(loginSessions)
    .innerJoin(users, eq(loginSessions.userId, users.id))
    .where(
      and(
        eq(loginSessions.sessionTokenHash, await hashSessionToken(token)),
        gt(loginSessions.sessionExpiresAt, new Date()),
        isNull(users.deletedAt),
      ),
    )
    .limit(1);
  return row ?? null;
}

/**
 * ログインの User-Agent を、今のものに変える。スマホアプリは更新してもログインし直さないため、
 * 使われている版がわかるよう、リクエストのたびに見比べて変わったときだけ呼ぶ
 */
export async function updateSessionUserAgent(
  sessionId: string,
  userAgent: string,
  d1: D1Database,
) {
  await getDb(d1)
    .update(loginSessions)
    .set({ userAgent: normalizeUserAgent(userAgent) })
    .where(eq(loginSessions.id, sessionId));
}

/**
 * ユーザーのログイン中の端末（期限内のもの）を、`currentSessionId` の端末（この端末）、
 * 最後に使った日の新しい順の残りの順に返す。この端末には `isCurrent` を立てる
 */
export async function listUserSessions(
  userId: string,
  currentSessionId: string,
  d1: D1Database,
) {
  const rows = await getDb(d1)
    .select({
      id: loginSessions.id,
      userAgent: loginSessions.userAgent,
      refreshedAt: loginSessions.refreshedAt,
      createdAt: loginSessions.createdAt,
    })
    .from(loginSessions)
    .where(
      and(
        eq(loginSessions.userId, userId),
        gt(loginSessions.refreshExpiresAt, new Date()),
      ),
    )
    // 秒単位のため、同じ秒のものは rowid（ログインした順）で新しい順に並べる
    .orderBy(desc(loginSessions.refreshedAt), desc(sql`rowid`));
  // この端末を見つけやすいよう、先頭に出す（ほかは新しい順のまま）
  return rows
    .map((row) => ({ ...row, isCurrent: row.id === currentSessionId }))
    .sort((a, b) => Number(b.isCurrent) - Number(a.isCurrent));
}

/**
 * ユーザーの端末を 1 つログアウトさせる。以降、その端末のトークンでは何も参照できない。別のユーザーの端末は
 * ログアウトさせないよう、ユーザーの一致を WHERE に含める。ログアウトさせた端末があったかを返す
 */
export async function deleteUserSession(
  userId: string,
  sessionId: string,
  d1: D1Database,
): Promise<boolean> {
  const deleted = await getDb(d1)
    .delete(loginSessions)
    .where(
      and(eq(loginSessions.id, sessionId), eq(loginSessions.userId, userId)),
    )
    .returning({ id: loginSessions.id });
  return deleted.length > 0;
}

/**
 * ユーザーのすべての端末をログアウトさせる。ほかの端末に残った
 * Cookie も、次のリクエストからは使えなくなる
 */
export async function deleteUserSessions(userId: string, d1: D1Database) {
  await getDb(d1).delete(loginSessions).where(eq(loginSessions.userId, userId));
}
