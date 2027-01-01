// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { appLoginCodes, loginSessions, users } from "@/db/schema";
import { createTestDb, TEST_D1, type TestDb } from "@/db/testing/testDb";
import {
  APP_LOGIN_CODE_MAX_AGE_SECONDS,
  APP_LOGIN_REDIRECT_URIS,
} from "@/domain/auth/appLogin";
import { createCodeChallenge } from "@/infrastructure/auth/oidc";
import {
  deleteUserSession,
  getSession,
  listUserSessions,
} from "@/infrastructure/auth/sessions";
import { exchangeAppLoginToken, issueAppLoginCode } from "./appLogin";

vi.mock("@/db/client", () => import("@/db/testing/testDb"));

const [REDIRECT_URI] = APP_LOGIN_REDIRECT_URIS;
const CODE_VERIFIER = "dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk";
const USER_AGENT = "CANSHI/1.0.0 (iPhone; iOS 26.1)";

let db: TestDb;

beforeEach(async () => {
  ({ db } = await createTestDb());
  await db.insert(users).values([
    { id: "user-1", name: "管理者", email: "owner@example.com" },
    { id: "user-2", name: "家族", email: "family@example.com" },
  ]);
});

afterEach(() => {
  vi.useRealTimers();
});

async function issue(email = "owner@example.com") {
  return issueAppLoginCode(
    email,
    {
      redirectUri: REDIRECT_URI,
      codeChallenge: await createCodeChallenge(CODE_VERIFIER),
      state: "app-state",
    },
    TEST_D1,
  );
}

const exchange = (code: string, override: Record<string, string> = {}) =>
  exchangeAppLoginToken(
    {
      grantType: "authorization_code",
      code,
      codeVerifier: CODE_VERIFIER,
      redirectUri: REDIRECT_URI,
      ...override,
    },
    USER_AGENT,
    TEST_D1,
  );

describe("issueAppLoginCode", () => {
  it("コードそのものは保存せず、交換されるまでセッションを作らない", async () => {
    const code = await issue();

    const [row] = await db.select().from(appLoginCodes);
    expect(row).toMatchObject({ userId: "user-1", redirectUri: REDIRECT_URI });
    expect(JSON.stringify(row)).not.toContain(code);
    expect(await db.select().from(loginSessions)).toEqual([]);
  });

  it("はじめてのメールアドレスでは、ユーザーを作る", async () => {
    const session = await exchange(await issue("New@example.com"));

    expect(await getSession(session?.token ?? "", TEST_D1)).toMatchObject({
      user: { email: "new@example.com" },
    });
  });

  it("使われないまま期限を過ぎたコードは、次に発行したときに消す", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    await issue();
    vi.advanceTimersByTime((APP_LOGIN_CODE_MAX_AGE_SECONDS + 1) * 1000);
    await issue("family@example.com");

    expect(
      (await db.select().from(appLoginCodes)).map(({ userId }) => userId),
    ).toEqual(["user-2"]);
  });
});

describe("exchangeAppLoginToken", () => {
  it("セッションのトークンと交換でき、端末の一覧からログアウトさせられる", async () => {
    const session = await exchange(await issue());

    const token = session?.token ?? "";
    expect((await getSession(token, TEST_D1))?.user.id).toBe("user-1");
    const [listed] = await listUserSessions("user-1", "", TEST_D1);
    expect(listed.userAgent).toBe(USER_AGENT);

    await deleteUserSession("user-1", listed.id, TEST_D1);
    expect(await getSession(token, TEST_D1)).toBeNull();
  });

  it("コードは 1 回しか使えない", async () => {
    const code = await issue();

    expect(await exchange(code)).not.toBeNull();
    expect(await exchange(code)).toBeNull();
    expect(await db.select().from(loginSessions)).toHaveLength(1);
  });

  it("期限が切れたコードは使えない", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    const code = await issue();
    vi.advanceTimersByTime((APP_LOGIN_CODE_MAX_AGE_SECONDS + 1) * 1000);

    expect(await exchange(code)).toBeNull();
  });

  it.each([
    ["code_verifier", { codeVerifier: "x".repeat(43) }],
    ["戻り先", { redirectUri: "evil.example:/login/callback" }],
  ])(
    "%sが合わなければ断り、そのコードは使えなくなる",
    async (_label, override) => {
      const code = await issue();

      expect(await exchange(code, override)).toBeNull();
      expect(await exchange(code)).toBeNull();
      expect(await db.select().from(loginSessions)).toEqual([]);
    },
  );

  it("でたらめなコードは断る", async () => {
    expect(await exchange("unknown")).toBeNull();
  });

  it("リフレッシュトークンで、ログインし直さずに 2 つのトークンを作り直す", async () => {
    const first = await exchange(await issue());
    const refresh = (refreshToken: string) =>
      exchangeAppLoginToken(
        { grantType: "refresh_token", refreshToken },
        USER_AGENT,
        TEST_D1,
      );

    const second = await refresh(first?.refreshToken ?? "");

    expect((await getSession(second?.token ?? "", TEST_D1))?.user.id).toBe(
      "user-1",
    );
    expect(second?.refreshToken).not.toBe(first?.refreshToken);
    expect(await db.select().from(loginSessions)).toHaveLength(1);
    // セッショントークンは、作り直すためには使えない
    expect(await refresh(second?.token ?? "")).toBeNull();
  });
});
