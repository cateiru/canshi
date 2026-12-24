// @vitest-environment node
import { sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/sql-js";
import { migrate } from "drizzle-orm/sql-js/migrator";
import initSqlJs from "sql.js";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { getDb } from "@/db/client";
import { cats, householdMembers, households, users } from "@/db/schema";
import { SESSION_COOKIE_NAME } from "@/features/auth/domain/sessionToken";
import {
  createSession,
  deleteSession,
} from "@/features/auth/infrastructure/sessions";
import { GRAPHQL_PATH, handleGraphqlRequest } from "./handler";

let db: ReturnType<typeof getDb>;
vi.mock("@/db/client", () => ({
  getDb: () => db,
}));

const env = { DB: {} } as Pick<Env, "DB">;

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

function request(query: string, headers: Record<string, string> = {}) {
  return new Request(`https://canshi.test${GRAPHQL_PATH}`, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...headers },
    body: JSON.stringify({ query }),
  });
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

describe("handleGraphqlRequest", () => {
  it("Cookie のセッションで、参照できる猫だけを読める", async () => {
    const { token } = await createSession("user-1");

    const response = await handleGraphqlRequest(
      request(CATS_QUERY, {
        Cookie: `other=1; ${SESSION_COOKIE_NAME}=${token}`,
      }),
      env,
    );

    expect(response.status).toBe(200);
    expect(response.headers.get("Cache-Control")).toBe("private, no-store");
    expect(await response.json()).toEqual(USER_1_RESULT);
  });

  it("Authorization ヘッダーのセッションで読め、Cookie より優先する", async () => {
    const { token } = await createSession("user-1");
    const { token: otherToken } = await createSession("user-2");

    const response = await handleGraphqlRequest(
      request(CATS_QUERY, {
        Authorization: `Bearer ${token}`,
        Cookie: `${SESSION_COOKIE_NAME}=${otherToken}`,
      }),
      env,
    );

    expect(await response.json()).toEqual(USER_1_RESULT);
  });

  it("未ログイン・ログアウト済みのセッションは 401 で断る", async () => {
    const { token } = await createSession("user-1");
    await deleteSession(token);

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

  it("別のサイトからの読み取りを許可するヘッダーを返さない", async () => {
    const { token } = await createSession("user-1");
    const headers = {
      Cookie: `${SESSION_COOKIE_NAME}=${token}`,
      Origin: "https://evil.example",
    };

    const response = await handleGraphqlRequest(
      request(CATS_QUERY, headers),
      env,
    );
    const names = [...response.headers.keys()];

    expect(names.filter((name) => name.startsWith("access-control-"))).toEqual(
      [],
    );
  });

  it("リゾルバーの例外は、共通のログに残し、中身を応答に出さない", async () => {
    const consoleError = vi
      .spyOn(console, "error")
      .mockImplementation(() => {});
    const { token } = await createSession("user-1");
    await db.run(sql`ALTER TABLE cats RENAME TO broken_cats`);

    const response = await handleGraphqlRequest(
      request("{ cats { id } }", { Authorization: `Bearer ${token}` }),
      env,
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

  it("Authorization の形が正しくなければ、Cookie が有効でも断る", async () => {
    const { token } = await createSession("user-1");

    const response = await handleGraphqlRequest(
      request(CATS_QUERY, {
        Authorization: `Basic ${token}`,
        Cookie: `${SESSION_COOKIE_NAME}=${token}`,
      }),
      env,
    );

    expect(response.status).toBe(401);
  });

  it("開発時以外は、GET でクエリを実行せず、GraphiQL も出さない", async () => {
    const { token } = await createSession("user-1");

    for (const accept of ["application/json", "text/html"]) {
      const response = await handleGraphqlRequest(
        new Request(
          `https://canshi.test${GRAPHQL_PATH}?query=${encodeURIComponent(CATS_QUERY)}`,
          { headers: { Accept: accept, Authorization: `Bearer ${token}` } },
        ),
        env,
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
