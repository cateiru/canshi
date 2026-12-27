// @vitest-environment node
import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createTestDb, TEST_D1 } from "@/db/testing/testDb";
import { SESSION_COOKIE_NAME } from "@/features/auth/domain/sessionToken";
import { createSession } from "@/features/auth/infrastructure/sessions";
import { insertHouseholds } from "@/features/graphql/testing/fixtures";
import middleware from "./middleware";

vi.mock("@/db/client", () => import("@/db/testing/testDb"));
vi.mock("@opennextjs/cloudflare", () => ({
  getCloudflareContext: () => ({ env: { DB: TEST_D1 } }),
}));

let token: string;

beforeEach(async () => {
  await insertHouseholds((await createTestDb()).db);
  ({ token } = await createSession("user-1", undefined, TEST_D1));
});

const open = (path: string, headers: Record<string, string> = {}) =>
  middleware(new NextRequest(`https://canshi.test${path}`, { headers }));

/** middleware を通り抜けた（ページ・Route Handler に進む） */
const passes = (response: Response) =>
  response.headers.get("x-middleware-next") === "1";

describe("middleware", () => {
  it("Cookie・Authorization ヘッダーのセッションを通す", async () => {
    const cookie = { Cookie: `${SESSION_COOKIE_NAME}=${token}` };
    const authorization = { Authorization: `Bearer ${token}` };

    expect(passes(await open("/cats", cookie))).toBe(true);
    for (const path of ["/api/media/uploads", "/media/asset-1"]) {
      expect(passes(await open(path, cookie))).toBe(true);
      expect(passes(await open(path, authorization))).toBe(true);
    }
  });

  it("未ログインのブラウザは、ページならログイン画面へ、API・メディアなら 401 にする", async () => {
    const page = await open("/cats?x=1");
    expect(page.headers.get("Location")).toBe(
      "https://canshi.test/login?callbackUrl=%2Fcats%3Fx%3D1",
    );
    expect((await open("/media/asset-1")).status).toBe(401);
  });

  it("使えない Cookie は消す", async () => {
    const response = await open("/cats", {
      Cookie: `${SESSION_COOKIE_NAME}=unknown`,
    });

    expect(response.cookies.get(SESSION_COOKIE_NAME)?.value).toBe("");
  });

  it("使えない Authorization ヘッダーは、Cookie でログインしていても 401 にし、Cookie には触れない", async () => {
    const response = await open("/invitations/token/inviter-icon", {
      Authorization: "Bearer unknown",
      Cookie: `${SESSION_COOKIE_NAME}=${token}`,
    });

    expect(response.status).toBe(401);
    expect(response.cookies.get(SESSION_COOKIE_NAME)).toBeUndefined();
  });

  it("ページを開いたときに、前の版のガイドの Cookie を今の名前へ移す", async () => {
    const Cookie = "canshi-tour=user-1%3Afood";
    const cookiesOf = async (accept: string) =>
      (await open("/login", { Accept: accept, Cookie })).headers.getSetCookie();

    expect(await cookiesOf("text/html")).toEqual([
      expect.stringMatching(/^canshi-guide=user-1%3Afood; /),
      expect.stringMatching(/^canshi-tour=; .*Max-Age=0/),
    ]);
    expect(await cookiesOf("*/*")).toEqual([]);
  });

  it("ページを開いたときに、見た目の設定の Cookie を一度だけ付け直す", async () => {
    const page = { Accept: "text/html,application/xhtml+xml" };
    const Cookie = "canshi-theme=dark";

    // ログインしていないページ・ログイン画面への移動でも付け直す
    for (const path of ["/login", "/cats"]) {
      const cookies = (
        await open(path, { ...page, Cookie })
      ).headers.getSetCookie();
      expect(cookies).toContain(
        "canshi-theme=dark; Path=/; Max-Age=34560000; SameSite=Lax",
      );
    }

    const issued = `${Cookie}; canshi-appearance-issued=1`;
    expect(
      (
        await open("/login", { ...page, Cookie: issued })
      ).headers.getSetCookie(),
    ).toEqual([]);
    // 画面の中からの通信では、変えたばかりの設定を戻さないよう付けない
    expect(
      (await open("/login", { Accept: "*/*", Cookie })).headers.getSetCookie(),
    ).toEqual([]);
  });
});
