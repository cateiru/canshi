// @vitest-environment node

import { sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/sql-js";
import { migrate } from "drizzle-orm/sql-js/migrator";
import initSqlJs from "sql.js";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { getDb } from "@/db/client";
import {
  cats,
  householdMembers,
  households,
  loginSessions,
  users,
} from "@/db/schema";
import { TEST_D1 } from "@/db/testing/testDb";
import { TOUR_COOKIE_NAME } from "@/domain/tour/tourCookie";
import {
  createSession,
  deleteUserSessions,
} from "@/infrastructure/auth/sessions";
import { sessionCookieNames } from "@/presentation/auth/sessionCookies";
import { createFakeRateLimiter } from "@/testing/rate-limits/fakeRateLimiter";
import type { GraphqlEnv } from "./context";
import { handleGraphqlRequest } from "./handler";
import { GRAPHQL_PATH } from "./server";

const { session: SESSION_COOKIE_NAME, refresh: REFRESH_COOKIE_NAME } =
  sessionCookieNames("https://canshi.test");

let db: ReturnType<typeof getDb>;
vi.mock("@/db/client", () => ({
  getDb: () => db,
}));

const env = { DB: {} } as GraphqlEnv;

beforeEach(async () => {
  const SQL = await initSqlJs();
  db = drizzle(new SQL.Database()) as unknown as ReturnType<typeof getDb>;
  await migrate(db as unknown as ReturnType<typeof drizzle>, {
    migrationsFolder: "./drizzle",
  });
  await db.insert(users).values([
    { id: "user-1", name: "ユーザー1", email: "user-1@example.com" },
    { id: "user-2", name: "ユーザー2", email: "user-2@example.com" },
  ]);
  await db.insert(households).values([
    { id: "house-1", name: "家1" },
    { id: "house-2", name: "ほかの人の家" },
  ]);
  await db.insert(householdMembers).values([
    { householdId: "house-1", userId: "user-1", role: "owner" },
    { householdId: "house-2", userId: "user-2", role: "owner" },
  ]);
  await db.insert(cats).values([
    {
      id: "cat-1",
      name: "たま",
      sex: "female",
      birthDate: "2020-04-01",
      birthDatePrecision: "month",
      coatColor: "dark_brown",
      householdId: "house-1",
    },
    { id: "cat-2", name: "くろ", sex: "male", householdId: "house-2" },
  ]);
});

afterEach(() => {
  vi.restoreAllMocks();
});

function request(query: string, headers: Record<string, string> = {}) {
  return new Request(`https://canshi.test${GRAPHQL_PATH}`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Origin: "https://canshi.test",
      ...headers,
    },
    body: JSON.stringify({ query }),
  });
}

async function errorCode(response: Response) {
  const body = (await response.json()) as {
    errors: { extensions: { code: string } }[];
  };
  return body.errors[0].extensions.code;
}

const CATS_QUERY =
  "{ viewer { id name } cats { id name sex birthDate birthDatePrecision coatColor memorialDate } }";

const USER_1_RESULT = {
  data: {
    viewer: { id: "user-1", name: "ユーザー1" },
    cats: [
      {
        id: "cat-1",
        name: "たま",
        sex: "FEMALE",
        birthDate: "2020-04-01",
        birthDatePrecision: "MONTH",
        coatColor: "DARK_BROWN",
        memorialDate: null,
      },
    ],
  },
};

/** 応答の後の処理。このテストでは使わない */
const defer = () => {};

describe("handleGraphqlRequest", () => {
  it("Cookie のセッションで、参照できる猫だけを読める", async () => {
    const { token } = await createSession("user-1", undefined, TEST_D1);

    const response = await handleGraphqlRequest(
      request(CATS_QUERY, {
        Cookie: `other=1; ${SESSION_COOKIE_NAME}=${token}`,
      }),
      env,
      defer,
    );

    expect(response.status).toBe(200);
    expect(response.headers.get("Cache-Control")).toBe("private, no-store");
    expect(await response.json()).toEqual(USER_1_RESULT);
  });

  it("Authorization ヘッダーのセッションで読め、Cookie より優先する", async () => {
    const { token } = await createSession("user-1", undefined, TEST_D1);
    const { token: otherToken } = await createSession(
      "user-2",
      undefined,
      TEST_D1,
    );

    const response = await handleGraphqlRequest(
      request(CATS_QUERY, {
        Authorization: `Bearer ${token}`,
        Cookie: `${SESSION_COOKIE_NAME}=${otherToken}`,
      }),
      env,
      defer,
    );

    expect(await response.json()).toEqual(USER_1_RESULT);
  });

  it("スマホアプリの版が変わったら、セッションの User-Agent を今のものにする", async () => {
    const { token } = await createSession(
      "user-1",
      {
        userAgent: "CANSHI/1.0.0 (iPhone; iOS 26.1)",
      },
      TEST_D1,
    );
    const savedUserAgent = async () =>
      (await db.select().from(loginSessions))[0].userAgent;
    const send = (userAgent: string) =>
      handleGraphqlRequest(
        request(CATS_QUERY, {
          Authorization: `Bearer ${token}`,
          "User-Agent": userAgent,
        }),
        env,
        defer,
      );

    await send("CANSHI/1.1.0 (iPhone; iOS 26.2)");
    expect(await savedUserAgent()).toBe("CANSHI/1.1.0 (iPhone; iOS 26.2)");

    // ブラウザなど、アプリ以外のものでは変えない
    await send("Mozilla/5.0");
    expect(await savedUserAgent()).toBe("CANSHI/1.1.0 (iPhone; iOS 26.2)");
  });

  it("セッショントークンが切れていれば作り直し、応答に新しい Cookie を付ける", async () => {
    const { refreshToken } = await createSession("user-1", undefined, TEST_D1);
    const send = (query: string) =>
      handleGraphqlRequest(
        request(query, { Cookie: `${REFRESH_COOKIE_NAME}=${refreshToken}` }),
        env,
        defer,
      );
    const cookieNames = (response: Response) =>
      response.headers.getSetCookie().map((value) => value.split("=")[0]);

    const response = await send(CATS_QUERY);
    expect(await response.json()).toEqual(USER_1_RESULT);
    expect(cookieNames(response)).toEqual([
      SESSION_COOKIE_NAME,
      REFRESH_COOKIE_NAME,
    ]);

    // 同じリクエストでログアウトしたときは、後に置いた「消す」ほうが効く
    const logout = await send("mutation { logout { isCurrent } }");
    expect(cookieNames(logout)).toEqual([
      SESSION_COOKIE_NAME,
      REFRESH_COOKIE_NAME,
      SESSION_COOKIE_NAME,
      REFRESH_COOKIE_NAME,
      TOUR_COOKIE_NAME,
    ]);
    expect(await db.select().from(loginSessions)).toEqual([]);
  });

  it("未ログイン・ログアウト済みのセッションは 401 で断る", async () => {
    const { token } = await createSession("user-1", undefined, TEST_D1);
    await deleteUserSessions("user-1", TEST_D1);

    const cases: Record<string, string>[] = [
      {},
      { Authorization: "Bearer unknown" },
      { Authorization: `Bearer ${token}` },
      { Cookie: `${SESSION_COOKIE_NAME}=${token}` },
    ];
    for (const headers of cases) {
      const response = await handleGraphqlRequest(
        request(CATS_QUERY, headers),
        env,
        defer,
      );
      expect(response.status).toBe(401);
      expect(await response.json()).toEqual({
        errors: [
          {
            message: "ログインが必要です",
            extensions: { code: "UNAUTHENTICATED" },
          },
        ],
      });
    }
  });

  it.each(["https://evil.example", "https://canshi.test:8443", "null"])(
    "別の Origin（%s）からのリクエストは断り、CORS も許可しない",
    async (origin) => {
      const { token } = await createSession("user-1", undefined, TEST_D1);

      const response = await handleGraphqlRequest(
        request(CATS_QUERY, {
          Cookie: `${SESSION_COOKIE_NAME}=${token}`,
          Origin: origin,
        }),
        env,
        defer,
      );

      expect(response.status).toBe(403);
      expect(await errorCode(response)).toBe("FORBIDDEN");
      expect(
        [...response.headers.keys()].filter((name) =>
          name.startsWith("access-control-"),
        ),
      ).toEqual([]);
    },
  );

  it("Origin のないリクエストは、Authorization があるときだけ受け付ける", async () => {
    const { token } = await createSession("user-1", undefined, TEST_D1);
    const withoutOrigin = (headers: Record<string, string>) => {
      const result = request(CATS_QUERY, headers);
      result.headers.delete("Origin");
      return handleGraphqlRequest(result, env, defer);
    };

    expect(
      (await withoutOrigin({ Authorization: `Bearer ${token}` })).status,
    ).toBe(200);
    expect(
      (await withoutOrigin({ Cookie: `${SESSION_COOKIE_NAME}=${token}` }))
        .status,
    ).toBe(403);
  });

  it("プロキシを通したアクセスでは、X-Forwarded-Host と Origin を比べる", async () => {
    const { token } = await createSession("user-1", undefined, TEST_D1);

    const response = await handleGraphqlRequest(
      request(CATS_QUERY, {
        Cookie: `${SESSION_COOKIE_NAME}=${token}`,
        "X-Forwarded-Host": "canshi.app",
        Origin: "https://canshi.app",
      }),
      env,
      defer,
    );

    expect(response.status).toBe(200);
  });

  it("application/json 以外の本文は断る", async () => {
    const { token } = await createSession("user-1", undefined, TEST_D1);
    const send = (contentType: string) =>
      handleGraphqlRequest(
        request(CATS_QUERY, {
          Authorization: `Bearer ${token}`,
          "Content-Type": contentType,
        }),
        env,
        defer,
      );

    for (const contentType of [
      "text/plain",
      "application/graphql",
      "application/x-www-form-urlencoded",
      "multipart/form-data; boundary=application/json",
    ]) {
      const response = await send(contentType);
      expect(response.status).toBe(415);
      expect(await errorCode(response)).toBe("UNSUPPORTED_MEDIA_TYPE");
    }
    expect((await send("application/json; charset=utf-8")).status).toBe(200);
  });

  it("ユーザーごとに数え、短い時間に集中したら断る", async () => {
    const [{ token }, { token: otherToken }] = [
      await createSession("user-1", undefined, TEST_D1),
      await createSession("user-2", undefined, TEST_D1),
    ];
    const limitedEnv = {
      ...env,
      APP_API_RATE_LIMITER: createFakeRateLimiter(1),
    };
    const send = (value: string) =>
      handleGraphqlRequest(
        request(CATS_QUERY, { Authorization: `Bearer ${value}` }),
        limitedEnv,
        defer,
      );

    expect((await send(token)).status).toBe(200);
    const limited = await send(token);
    expect(limited.status).toBe(429);
    expect(limited.headers.get("Retry-After")).toBe("60");
    expect(await errorCode(limited)).toBe("RATE_LIMITED");
    expect((await send(otherToken)).status).toBe(200);
  });

  it("セッションを確かめられなかったときも、例外の中身を返さない", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const { token } = await createSession("user-1", undefined, TEST_D1);
    vi.spyOn(db, "select").mockImplementation(() => {
      throw new Error("D1_ERROR: 秘密の内容");
    });

    const response = await handleGraphqlRequest(
      request(CATS_QUERY, { Authorization: `Bearer ${token}` }),
      env,
      defer,
    );

    expect(response.status).toBe(500);
    const text = await response.text();
    expect(text).toContain("INTERNAL_SERVER_ERROR");
    expect(text).not.toContain("秘密の内容");
  });

  it("リゾルバーの例外は、共通のログに残し、中身を応答に出さない", async () => {
    const consoleError = vi
      .spyOn(console, "error")
      .mockImplementation(() => {});
    const { token } = await createSession("user-1", undefined, TEST_D1);
    await db.run(sql`ALTER TABLE cats RENAME TO broken_cats`);

    const response = await handleGraphqlRequest(
      request("{ cats { id } }", { Authorization: `Bearer ${token}` }),
      env,
      defer,
    );

    expect(await response.text()).not.toContain("no such table");
    // Mackerel に送る構造化イベントには、決まった文言と例外の名前だけを入れる
    expect(consoleError.mock.calls[0]).toEqual([
      {
        event: "app.error",
        message: "GraphQL の処理に失敗しました",
        errorName: expect.any(String),
      },
    ]);
    consoleError.mockRestore();
  });

  it("利用者が接続を切ったときの例外は、エラーとして残さない", async () => {
    const { token } = await createSession("user-1", undefined, TEST_D1);
    const consoleError = vi.spyOn(console, "error").mockReturnValue(undefined);
    // セッションを読めなくして、処理の途中で例外を起こす
    db = undefined as unknown as typeof db;
    const send = (signal?: AbortSignal) =>
      handleGraphqlRequest(
        new Request(request(CATS_QUERY, { Authorization: `Bearer ${token}` }), {
          signal,
        }),
        env,
        defer,
      );

    await send(AbortSignal.abort());
    expect(consoleError).not.toHaveBeenCalled();

    await send();
    expect(consoleError).toHaveBeenCalled();
    consoleError.mockRestore();
  });

  it("Cookie でログインしている端末をログアウトすると、その Cookie を消す", async () => {
    const logout = async (headers: Record<string, string>) => {
      const response = await handleGraphqlRequest(
        request("mutation { logout { isCurrent } }", headers),
        env,
        defer,
      );
      expect(await response.json()).toEqual({
        data: { logout: { isCurrent: true } },
      });
      return response.headers.getSetCookie();
    };

    const { token } = await createSession("user-1", undefined, TEST_D1);
    const cookie = `${SESSION_COOKIE_NAME}=${token}`;
    const expired = await logout({ Cookie: cookie });
    expect(expired.map((value) => value.split("=")[0])).toEqual([
      SESSION_COOKIE_NAME,
      REFRESH_COOKIE_NAME,
      TOUR_COOKIE_NAME,
    ]);
    for (const value of expired) {
      expect(value).toMatch(/^[\w-]+=;/);
      expect(value).toContain("Path=/");
      expect(value).toContain("Max-Age=0");
    }
    const next = await handleGraphqlRequest(
      request(CATS_QUERY, { Cookie: cookie }),
      env,
      defer,
    );
    expect(next.status).toBe(401);
    expect(next.headers.getSetCookie()).toEqual([]);

    // スマホアプリは Cookie を使わない
    const { token: appToken } = await createSession(
      "user-1",
      undefined,
      TEST_D1,
    );
    expect(await logout({ Authorization: `Bearer ${appToken}` })).toEqual([]);
  });

  it("Authorization の形が正しくなければ、Cookie が有効でも断る", async () => {
    const { token } = await createSession("user-1", undefined, TEST_D1);

    const response = await handleGraphqlRequest(
      request(CATS_QUERY, {
        Authorization: `Basic ${token}`,
        Cookie: `${SESSION_COOKIE_NAME}=${token}`,
      }),
      env,
      defer,
    );

    expect(response.status).toBe(401);
  });

  it("開発時以外は、GET でクエリを実行せず、GraphiQL も出さない", async () => {
    const { token } = await createSession("user-1", undefined, TEST_D1);

    for (const accept of ["application/json", "text/html"]) {
      const response = await handleGraphqlRequest(
        new Request(
          `https://canshi.test${GRAPHQL_PATH}?query=${encodeURIComponent(CATS_QUERY)}`,
          { headers: { Accept: accept, Authorization: `Bearer ${token}` } },
        ),
        env,
        defer,
      );

      expect(response.status).toBe(405);
      expect(response.headers.get("Allow")).toBe("POST");
      expect(await response.json()).toEqual({
        errors: [
          {
            message: "GraphQL は POST で送ってください",
            extensions: { code: "METHOD_NOT_ALLOWED" },
          },
        ],
      });
    }
  });
});
