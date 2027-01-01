// @vitest-environment node
import { eq } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { loginSessions, users } from "@/db/schema";
import { createTestDb, TEST_D1, type TestDb } from "@/db/testing/testDb";
import {
  hashSessionToken,
  REFRESH_RETRY_SECONDS,
  REFRESH_TOKEN_MAX_AGE_SECONDS,
  SESSION_TOKEN_MAX_AGE_SECONDS,
} from "@/domain/auth/sessionToken";
import {
  createSession,
  deleteUserSession,
  deleteUserSessions,
  getSession,
  listUserSessions,
  refreshSession,
} from "./sessions";

vi.mock("@/db/client", () => import("@/db/testing/testDb"));

const NOW = new Date("2027-01-01T00:00:00Z");

let db: TestDb;

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ["Date"], now: NOW });
  ({ db } = await createTestDb());
  await db.insert(users).values([
    { id: "user-1", name: "管理者", role: "admin", email: "owner@example.com" },
    { id: "user-2", name: "家族", email: "family@example.com" },
  ]);
});

afterEach(() => {
  vi.useRealTimers();
});

const passSeconds = (seconds: number) =>
  vi.setSystemTime(Date.now() + seconds * 1000);

const login = (userId = "user-1", userAgent?: string) =>
  createSession(userId, { userAgent }, TEST_D1);

const userIdOf = async (token: string | undefined) =>
  (await getSession(token ?? "", TEST_D1))?.user.id ?? null;

/** 作り直せるはずのトークンで作り直す */
async function refresh(refreshToken: string) {
  const tokens = await refreshSession(refreshToken, TEST_D1);
  if (!tokens) {
    throw new Error("トークンを作り直せませんでした");
  }
  return tokens;
}

describe("createSession", () => {
  it("セッショントークンでユーザーを引ける。1 日で期限が切れる", async () => {
    const { token } = await login();
    expect(await userIdOf(token)).toBe("user-1");

    passSeconds(SESSION_TOKEN_MAX_AGE_SECONDS - 1);
    expect(await userIdOf(token)).toBe("user-1");
    passSeconds(1);
    expect(await userIdOf(token)).toBeNull();
  });

  it("DB にはトークンそのものではなくハッシュを保存する", async () => {
    const { token, refreshToken } = await login();

    const [row] = await db.select().from(loginSessions);
    expect(row.sessionTokenHash).toBe(await hashSessionToken(token));
    expect(row.refreshTokenHash).toBe(await hashSessionToken(refreshToken));
    expect(JSON.stringify(row)).not.toContain(token);
    expect(JSON.stringify(row)).not.toContain(refreshToken);
  });

  it("ログインのたびに別のトークンと ID を発行し、ブラウザの User-Agent を保存する", async () => {
    const first = await login("user-1", "  Mozilla/5.0 (iPhone)  ");
    const second = await login();

    expect(
      new Set([
        first.token,
        first.refreshToken,
        second.token,
        second.refreshToken,
      ]).size,
    ).toBe(4);
    expect(first.id).not.toBe(second.id);
    expect(await getSession(first.token, TEST_D1)).toMatchObject({
      id: first.id,
      userAgent: "Mozilla/5.0 (iPhone)",
    });
  });

  it("同じユーザーの期限切れのログインを削除する。セッショントークンだけが切れたものは残す", async () => {
    await login("user-1", "期限切れ");
    await login("user-2");
    passSeconds(
      REFRESH_TOKEN_MAX_AGE_SECONDS - SESSION_TOKEN_MAX_AGE_SECONDS - 1,
    );
    await login("user-1", "使える");
    passSeconds(SESSION_TOKEN_MAX_AGE_SECONDS + 1);
    await login("user-1", "新しい");

    const rows = await db.select().from(loginSessions);
    expect(rows.map(({ userId, userAgent }) => [userId, userAgent])).toEqual([
      ["user-2", null],
      ["user-1", "使える"],
      ["user-1", "新しい"],
    ]);
  });
});

describe("refreshSession", () => {
  it("2 つのトークンを作り直し、期限を延ばす。毎日使えば、ログアウトにならない", async () => {
    const { id, ...first } = await login();
    let tokens: Awaited<ReturnType<typeof refresh>> = first;

    for (let day = 0; day < 10; day++) {
      passSeconds(SESSION_TOKEN_MAX_AGE_SECONDS);
      const next = await refresh(tokens.refreshToken);
      expect(next.token).not.toBe(tokens.token);
      expect(next.refreshToken).not.toBe(tokens.refreshToken);
      tokens = next;
    }

    expect(await getSession(tokens.token, TEST_D1)).toMatchObject({
      id,
      user: { id: "user-1" },
    });
    expect(tokens.expiresAt.getTime() - Date.now()).toBe(
      SESSION_TOKEN_MAX_AGE_SECONDS * 1000,
    );
    expect(tokens.refreshExpiresAt.getTime() - Date.now()).toBe(
      REFRESH_TOKEN_MAX_AGE_SECONDS * 1000,
    );
    // ログインした日時は変えず、同じ行を使い続ける
    const rows = await db.select().from(loginSessions);
    expect(rows).toHaveLength(1);
    expect(rows[0].refreshedAt).toEqual(new Date());
  });

  it("7 日使わなければ、作り直せない", async () => {
    const { refreshToken } = await login();
    passSeconds(REFRESH_TOKEN_MAX_AGE_SECONDS);

    expect(await refreshSession(refreshToken, TEST_D1)).toBeNull();
  });

  it("でたらめなトークン・セッショントークンでは作り直せない", async () => {
    const { token } = await login();

    expect(await refreshSession("unknown", TEST_D1)).toBeNull();
    expect(await refreshSession(token, TEST_D1)).toBeNull();
    expect(await userIdOf(token)).toBe("user-1");
  });

  it("同時に送られても、どれにも同じトークンを返す", async () => {
    const { refreshToken } = await login();
    passSeconds(SESSION_TOKEN_MAX_AGE_SECONDS);

    const results = await Promise.all(
      [1, 2, 3].map(() => refresh(refreshToken)),
    );

    expect(new Set(results.map(({ token }) => token)).size).toBe(1);
    expect(new Set(results.map((result) => result.refreshToken)).size).toBe(1);
    expect(await userIdOf(results[0].token)).toBe("user-1");
  });

  it("応答を受け取れなかった端末には、少しの間、同じトークンと同じ期限を返す", async () => {
    const { refreshToken } = await login();
    const lost = await refresh(refreshToken);
    passSeconds(REFRESH_RETRY_SECONDS - 1);

    expect(await refresh(refreshToken)).toEqual(lost);
  });

  it("しばらくしてから前のトークンが送られてきたら、そのログインだけをログアウトさせる", async () => {
    const { refreshToken } = await login();
    const other = await login();
    const current = await refresh(refreshToken);
    passSeconds(REFRESH_RETRY_SECONDS);

    expect(await refreshSession(refreshToken, TEST_D1)).toBeNull();
    expect(await userIdOf(current.token)).toBeNull();
    expect(await refreshSession(current.refreshToken, TEST_D1)).toBeNull();
    expect(await userIdOf(other.token)).toBe("user-1");
  });

  it("ログアウトした端末では作り直せない", async () => {
    const { id, refreshToken } = await login();
    await refresh(refreshToken);
    await deleteUserSession("user-1", id, TEST_D1);

    expect(await refreshSession(refreshToken, TEST_D1)).toBeNull();
    expect(await db.select().from(loginSessions)).toEqual([]);
  });
});

describe("listUserSessions", () => {
  it("そのユーザーの期限内の端末を、この端末を先頭に、最後に使った新しい順で返す", async () => {
    await login("user-1", "期限切れ");
    passSeconds(REFRESH_TOKEN_MAX_AGE_SECONDS);
    const current = await login("user-1", "この端末");
    const first = await login("user-1", "先にログイン");
    await login("user-1", "後でログイン");
    await login("user-2", "ほかのユーザー");

    const list = async () =>
      (await listUserSessions("user-1", current.id, TEST_D1)).map(
        ({ userAgent, isCurrent }) => [userAgent, isCurrent],
      );
    expect(await list()).toEqual([
      ["この端末", true],
      ["後でログイン", false],
      ["先にログイン", false],
    ]);

    // セッショントークンが切れていても、作り直せる端末は出す
    passSeconds(SESSION_TOKEN_MAX_AGE_SECONDS + 1);
    await refresh(first.refreshToken);
    expect(await list()).toEqual([
      ["この端末", true],
      ["先にログイン", false],
      ["後でログイン", false],
    ]);
  });

  it("トークンのハッシュは返さない", async () => {
    const { id } = await login();

    expect(await listUserSessions("user-1", id, TEST_D1)).toEqual([
      {
        id,
        userAgent: null,
        refreshedAt: NOW,
        createdAt: expect.any(Date),
        isCurrent: true,
      },
    ]);
  });
});

describe("deleteUserSession", () => {
  it("指定した端末だけをログアウトさせる", async () => {
    const current = await login();
    const other = await login();

    expect(await deleteUserSession("user-1", other.id, TEST_D1)).toBe(true);

    expect(await userIdOf(other.token)).toBeNull();
    expect(await userIdOf(current.token)).toBe("user-1");
  });

  it("別のユーザーの端末はログアウトさせない", async () => {
    const other = await login("user-2");

    expect(await deleteUserSession("user-1", other.id, TEST_D1)).toBe(false);
    expect(await userIdOf(other.token)).toBe("user-2");
  });
});

describe("deleteUserSessions", () => {
  it("そのユーザーの端末だけをすべてログアウトさせる", async () => {
    const first = await login();
    const second = await login();
    const other = await login("user-2");

    await deleteUserSessions("user-1", TEST_D1);

    expect(await userIdOf(first.token)).toBeNull();
    expect(await userIdOf(second.token)).toBeNull();
    expect(await userIdOf(other.token)).toBe("user-2");
    expect(
      await db
        .select()
        .from(loginSessions)
        .where(eq(loginSessions.userId, "user-1")),
    ).toEqual([]);
  });
});
