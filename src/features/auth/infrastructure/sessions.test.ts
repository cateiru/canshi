// @vitest-environment node

import { eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/sql-js";
import { migrate } from "drizzle-orm/sql-js/migrator";
import initSqlJs from "sql.js";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { getDb } from "@/db/client";
import { sessions, users } from "@/db/schema";
import { TEST_D1 } from "@/db/testing/testDb";
import {
  hashSessionToken,
  SESSION_MAX_AGE_SECONDS,
} from "../domain/sessionToken";
import {
  createSession,
  deleteSession,
  deleteUserSession,
  deleteUserSessions,
  getSessionUser,
  listUserSessions,
} from "./sessions";

// `src/features/notifications/queries.test.ts` と同様に `getDb` をテスト用の sql.js に差し替える
let db: ReturnType<typeof getDb>;
vi.mock("@/db/client", () => ({
  getDb: () => db,
}));

beforeEach(async () => {
  const SQL = await initSqlJs();
  db = drizzle(new SQL.Database()) as unknown as ReturnType<typeof getDb>;
  await migrate(db as unknown as ReturnType<typeof drizzle>, {
    migrationsFolder: "./drizzle",
  });
  await db.insert(users).values([
    { id: "user-1", name: "管理者", role: "admin", email: "owner@example.com" },
    { id: "user-2", name: "家族", email: "family@example.com" },
  ]);
});

describe("createSession / getSessionUser", () => {
  it("作ったセッションのトークンでユーザーを引ける", async () => {
    const { token, expiresAt } = await createSession(
      "user-1",
      undefined,
      TEST_D1,
    );

    expect((await getSessionUser(token, TEST_D1))?.id).toBe("user-1");
    // ログインから 30 日で期限が切れる
    expect(expiresAt.getTime() - Date.now()).toBeGreaterThan(
      (SESSION_MAX_AGE_SECONDS - 60) * 1000,
    );
  });

  it("DB にはトークンそのものではなくハッシュを保存する", async () => {
    const { token } = await createSession("user-1", undefined, TEST_D1);

    const rows = await db.select().from(sessions);
    expect(rows).toHaveLength(1);
    expect(rows[0].tokenHash).not.toBe(token);
    expect(rows[0].tokenHash).toBe(await hashSessionToken(token));
  });

  it("ログインしたブラウザの User-Agent を保存し、セッションごとに別の ID を振る", async () => {
    await createSession(
      "user-1",
      { userAgent: "  Mozilla/5.0 (iPhone)  " },
      TEST_D1,
    );
    await createSession("user-1", undefined, TEST_D1);

    const rows = await db.select().from(sessions);
    expect(rows.map((row) => row.userAgent).sort()).toEqual([
      "Mozilla/5.0 (iPhone)",
      null,
    ]);
    expect(rows[0].id).toMatch(/^[0-9a-f]{32}$/);
    expect(rows[0].id).not.toBe(rows[1].id);
  });

  it("ログインのたびに別のトークンを発行する", async () => {
    const first = await createSession("user-1", undefined, TEST_D1);
    const second = await createSession("user-1", undefined, TEST_D1);

    expect(first.token).not.toBe(second.token);
    expect((await getSessionUser(first.token, TEST_D1))?.id).toBe("user-1");
    expect((await getSessionUser(second.token, TEST_D1))?.id).toBe("user-1");
  });

  it("存在しないトークン・期限切れのセッションでは null", async () => {
    expect(await getSessionUser("unknown-token", TEST_D1)).toBeNull();

    const { token } = await createSession("user-2", undefined, TEST_D1);
    await db
      .update(sessions)
      .set({ expiresAt: new Date(Date.now() - 1000) })
      .where(eq(sessions.tokenHash, await hashSessionToken(token)));
    expect(await getSessionUser(token, TEST_D1)).toBeNull();
  });

  it("メールアドレスを持たないユーザーのセッションでは null（ログインし直してもらう）", async () => {
    await db
      .insert(users)
      .values({ id: "legacy", name: "以前のユーザー", emailHash: "hash" });
    const { token } = await createSession("legacy", undefined, TEST_D1);

    expect(await getSessionUser(token, TEST_D1)).toBeNull();

    await db
      .update(users)
      .set({ email: "legacy@example.com" })
      .where(eq(users.id, "legacy"));
    expect((await getSessionUser(token, TEST_D1))?.id).toBe("legacy");
  });

  it("新しくログインすると、同じユーザーの期限切れのセッションを削除する", async () => {
    const expired = await createSession("user-1", undefined, TEST_D1);
    await db
      .update(sessions)
      .set({ expiresAt: new Date(Date.now() - 1000) })
      .where(eq(sessions.tokenHash, await hashSessionToken(expired.token)));
    await createSession("user-2", undefined, TEST_D1);
    await createSession("user-1", undefined, TEST_D1);

    const rows = await db.select().from(sessions);
    expect(rows.map((row) => row.userId).sort()).toEqual(["user-1", "user-2"]);
  });
});

describe("deleteSession", () => {
  it("ログアウトしたセッションだけを使えなくする", async () => {
    const loggedOut = await createSession("user-1", undefined, TEST_D1);
    const other = await createSession("user-1", undefined, TEST_D1);

    await deleteSession(loggedOut.token, TEST_D1);

    expect(await getSessionUser(loggedOut.token, TEST_D1)).toBeNull();
    expect((await getSessionUser(other.token, TEST_D1))?.id).toBe("user-1");
  });
});

describe("deleteUserSessions", () => {
  it("そのユーザーのセッションだけをすべて使えなくする", async () => {
    const first = await createSession("user-1", undefined, TEST_D1);
    const second = await createSession("user-1", undefined, TEST_D1);
    const other = await createSession("user-2", undefined, TEST_D1);

    await deleteUserSessions("user-1", TEST_D1);

    expect(await getSessionUser(first.token, TEST_D1)).toBeNull();
    expect(await getSessionUser(second.token, TEST_D1)).toBeNull();
    expect((await getSessionUser(other.token, TEST_D1))?.id).toBe("user-2");
  });
});

describe("listUserSessions", () => {
  it("そのユーザーの期限内のセッションを、この端末を先頭に新しい順で返す", async () => {
    const current = await createSession(
      "user-1",
      { userAgent: "current" },
      TEST_D1,
    );
    await createSession("user-1", { userAgent: "first" }, TEST_D1);
    await createSession("user-1", { userAgent: "second" }, TEST_D1);
    const expired = await createSession(
      "user-1",
      { userAgent: "expired" },
      TEST_D1,
    );
    await db
      .update(sessions)
      .set({ expiresAt: new Date(Date.now() - 1000) })
      .where(eq(sessions.tokenHash, await hashSessionToken(expired.token)));
    await createSession("user-2", { userAgent: "other" }, TEST_D1);

    const list = await listUserSessions("user-1", current.token, TEST_D1);

    expect(
      list.map(({ userAgent, isCurrent }) => ({ userAgent, isCurrent })),
    ).toEqual([
      { userAgent: "current", isCurrent: true },
      { userAgent: "second", isCurrent: false },
      { userAgent: "first", isCurrent: false },
    ]);
    // トークンのハッシュは返さない
    expect(list[0]).not.toHaveProperty("tokenHash");
    expect(list[0].createdAt).toBeInstanceOf(Date);
  });

  it("Cookie がなければ、どのセッションにも印を付けない", async () => {
    await createSession("user-1", undefined, TEST_D1);

    const list = await listUserSessions("user-1", undefined, TEST_D1);

    expect(list.map((session) => session.isCurrent)).toEqual([false]);
  });
});

describe("deleteUserSession", () => {
  async function sessionIdOf(token: string) {
    const [row] = await db
      .select({ id: sessions.id })
      .from(sessions)
      .where(eq(sessions.tokenHash, await hashSessionToken(token)));
    return row.id;
  }

  it("指定した端末のセッションだけを使えなくする", async () => {
    const current = await createSession("user-1", undefined, TEST_D1);
    const other = await createSession("user-1", undefined, TEST_D1);

    const result = await deleteUserSession(
      "user-1",
      await sessionIdOf(other.token),
      current.token,
      TEST_D1,
    );

    expect(result).toEqual({ deleted: true, isCurrent: false });
    expect(await getSessionUser(other.token, TEST_D1)).toBeNull();
    expect((await getSessionUser(current.token, TEST_D1))?.id).toBe("user-1");
  });

  it("この端末のセッションを指定したときは、そのことを返す", async () => {
    const current = await createSession("user-1", undefined, TEST_D1);

    const result = await deleteUserSession(
      "user-1",
      await sessionIdOf(current.token),
      current.token,
      TEST_D1,
    );

    expect(result).toEqual({ deleted: true, isCurrent: true });
    expect(await getSessionUser(current.token, TEST_D1)).toBeNull();
  });

  it("別のユーザーのセッションは削除しない", async () => {
    const current = await createSession("user-1", undefined, TEST_D1);
    const other = await createSession("user-2", undefined, TEST_D1);

    const result = await deleteUserSession(
      "user-1",
      await sessionIdOf(other.token),
      current.token,
      TEST_D1,
    );

    expect(result).toEqual({ deleted: false, isCurrent: false });
    expect((await getSessionUser(other.token, TEST_D1))?.id).toBe("user-2");
  });
});
