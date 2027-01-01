// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";
import { loginSessions as loginSessionsTable, type User } from "@/db/schema";
import { createTestDb, TEST_D1, type TestDb } from "@/db/testing/testDb";
import {
  createSession,
  getSession,
  refreshSession,
} from "@/infrastructure/auth/sessions";
import { errorCodeOf, executeGraphql } from "@/testing/graphql/executeGraphql";
import { insertHouseholds } from "@/testing/graphql/fixtures";

vi.mock("@/db/client", () => import("@/db/testing/testDb"));

const IPHONE =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1";
const AUTH0 = {
  AUTH0_DOMAIN: "canshi-test.jp.auth0.com",
  AUTH0_CLIENT_ID: "client-id",
  AUTH0_CLIENT_SECRET: "secret",
};

type Session = Awaited<ReturnType<typeof createSession>>;

let db: TestDb;
let user: User;
let current: Session;
let other: Session;
const end = vi.fn();

beforeEach(async () => {
  ({ db } = await createTestDb());
  ({ user } = await insertHouseholds(db));
  current = await createSession("user-1", { userAgent: IPHONE }, TEST_D1);
  other = await createSession("user-1", undefined, TEST_D1);
  await createSession("user-2", undefined, TEST_D1);
  end.mockReset();
});

const execute = (query: string, variables?: object, env = {}) =>
  executeGraphql(
    user,
    query,
    { ...variables },
    {
      env,
      session: { id: current.id, end },
    },
  );

const loginSessions = async () =>
  (
    await execute(
      "{ viewer { loginSessions { id deviceName isCurrent loggedInAt lastAccessedAt } } }",
    )
  ).data.viewer.loginSessions;

const LOGOUT_SESSION =
  "mutation ($id: ID!) { logoutSession(id: $id) { isCurrent redirectTo } }";

const isLoggedIn = async ({ token }: Session) =>
  (await getSession(token, TEST_D1)) !== null;

describe("ログインしている端末", () => {
  it("自分の端末だけを、このリクエストを送った端末を先頭にして返す", async () => {
    expect(await loginSessions()).toEqual([
      {
        id: expect.any(String),
        deviceName: "iPhone・Safari",
        isCurrent: true,
        loggedInAt: expect.any(String),
        lastAccessedAt: expect.any(String),
      },
      expect.objectContaining({ deviceName: "不明な端末", isCurrent: false }),
    ]);
  });

  it("トークンを作り直すと、最終アクセス日だけが変わり、同じ端末のままにする", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(Date.now() + 24 * 60 * 60 * 1000);
    await refreshSession(other.refreshToken, TEST_D1);
    vi.useRealTimers();

    const [, refreshed] = await loginSessions();
    expect(refreshed.id).toBe(other.id);
    expect(
      Date.parse(refreshed.lastAccessedAt) - Date.parse(refreshed.loggedInAt),
    ).toBeGreaterThan(23 * 60 * 60 * 1000);
  });

  it("ほかの端末を選んでログアウトしても、この端末はログインしたままにする", async () => {
    const [, { id }] = await loginSessions();
    const { data } = await execute(LOGOUT_SESSION, { id });

    expect(data.logoutSession).toEqual({ isCurrent: false, redirectTo: null });
    expect(await isLoggedIn(other)).toBe(false);
    expect(await isLoggedIn(current)).toBe(true);
    expect(end).not.toHaveBeenCalled();
  });

  it("この端末を選ぶと、この端末をログアウトする", async () => {
    const [{ id }] = await loginSessions();
    const { data } = await execute(LOGOUT_SESSION, { id });

    expect(data.logoutSession).toEqual({
      isCurrent: true,
      redirectTo: "/login",
    });
    expect(await isLoggedIn(current)).toBe(false);
    expect(await isLoggedIn(other)).toBe(true);
    expect(end).toHaveBeenCalledOnce();
  });

  it("ほかのユーザーの端末は、存在しない端末と同じエラーにし、ログアウトしない", async () => {
    const rows = await db.select().from(loginSessionsTable);
    const others = rows.find(({ userId }) => userId === "user-2");
    const results = [];
    for (const id of [others?.id, "missing"]) {
      const result = await execute(LOGOUT_SESSION, { id });
      expect(errorCodeOf(result)).toBe("NOT_FOUND");
      results.push(result.errors?.[0].message);
    }
    expect(results[0]).toBe(results[1]);
    expect(await db.select().from(loginSessionsTable)).toHaveLength(3);
  });
});

describe("ログアウト", () => {
  it("この端末だけをログアウトする", async () => {
    const { data } = await execute("mutation { logout { isCurrent } }");

    expect(data.logout).toEqual({ isCurrent: true });
    expect(await isLoggedIn(current)).toBe(false);
    expect(await isLoggedIn(other)).toBe(true);
    expect(end).toHaveBeenCalledOnce();
  });

  it("すべての端末をログアウトする。ほかのユーザーはログインしたまま", async () => {
    const { data } = await execute(
      "mutation { logoutAllDevices { isCurrent redirectTo } }",
    );

    expect(data.logoutAllDevices).toEqual({
      isCurrent: true,
      redirectTo: "/login",
    });
    expect(
      (await db.select().from(loginSessionsTable)).map(({ userId }) => userId),
    ).toEqual(["user-2"]);
    expect(end).toHaveBeenCalledOnce();
  });

  it("Auth0 でログインする環境では、Auth0 からもログアウトする URL を返す", async () => {
    const { data } = await execute(
      "mutation { logout { redirectTo } }",
      {},
      AUTH0,
    );
    const url = new URL(data.logout.redirectTo);
    expect(url.origin + url.pathname).toBe(
      "https://canshi-test.jp.auth0.com/v2/logout",
    );
    expect(url.searchParams.get("returnTo")).toBe("https://canshi.test/login");
  });
});
