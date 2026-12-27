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

/** middleware を通り抜けた（ページに進む） */
const passes = (response: Response) =>
  response.headers.get("x-middleware-next") === "1";

describe("middleware", () => {
  it("ログインしているブラウザを通す", async () => {
    const cookie = { Cookie: `${SESSION_COOKIE_NAME}=${token}` };

    expect(passes(await open("/cats", cookie))).toBe(true);
  });

  it("未ログインのブラウザは、ログイン画面へ送る", async () => {
    expect((await open("/cats?x=1")).headers.get("Location")).toBe(
      "https://canshi.test/login?callbackUrl=%2Fcats%3Fx%3D1",
    );
  });

  it("API・写真の配信は、処理の中で確かめるため、そのまま通す", async () => {
    for (const path of ["/api/media/uploads", "/media/asset-1"]) {
      expect(passes(await open(path))).toBe(true);
    }
  });

  it("使えない Cookie は消す", async () => {
    const response = await open("/cats", {
      Cookie: `${SESSION_COOKIE_NAME}=unknown`,
    });

    expect(response.cookies.get(SESSION_COOKIE_NAME)?.value).toBe("");
  });
});
