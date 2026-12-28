// @vitest-environment node

import { beforeEach, describe, expect, it, vi } from "vitest";
import { TEST_D1 } from "@/db/testing/testDb";
import { createTestServer } from "@/server/testing/testServer";
import { signUnsubscribeToken } from "../infrastructure/unsubscribeToken";
import { defineEmailNotificationRoutes } from "./routes";

const SECRET = "test-email-unsubscribe-secret-0123456789";

const mocks = vi.hoisted(() => ({
  setEmailNotificationEnabled: vi.fn(),
}));
vi.mock("../application/mutations", () => ({
  setEmailNotificationEnabled: mocks.setEmailNotificationEnabled,
}));

/** `secret` が null なら、鍵のない環境 */
const request = (
  path: string,
  init?: RequestInit,
  secret: string | null = SECRET,
) =>
  createTestServer(defineEmailNotificationRoutes, {
    DB: TEST_D1,
    EMAIL_UNSUBSCRIBE_SECRET: secret ?? undefined,
  }).request(path, init);

/** メールのサービスが送る One-Click のリクエスト（RFC 8058 の 8.1） */
const oneClick = (token: string, secret?: string | null) =>
  request(
    `/unsubscribe/${token}/one-click`,
    {
      method: "POST",
      body: new URLSearchParams({ "List-Unsubscribe": "One-Click" }),
    },
    secret,
  );

beforeEach(() => {
  mocks.setEmailNotificationEnabled.mockReset();
});

describe("POST /unsubscribe/:token/one-click", () => {
  it("ログインしていなくても、トークンのユーザーのメールを止める", async () => {
    const response = await oneClick(
      await signUnsubscribeToken("user-1", SECRET),
    );

    // リダイレクトすると止められないことがあるため、200 を返す
    expect(response.status).toBe(200);
    expect(response.headers.get("Cache-Control")).toBe("no-store");
    expect(mocks.setEmailNotificationEnabled).toHaveBeenCalledExactlyOnceWith(
      "user-1",
      false,
      TEST_D1,
    );
  });

  it("使えないトークンでは 400 を返し、何も変えない", async () => {
    const response = await oneClick(
      await signUnsubscribeToken("user-1", `${SECRET}-other`),
    );

    expect(response.status).toBe(400);
    expect(mocks.setEmailNotificationEnabled).not.toHaveBeenCalled();
  });

  it("鍵のない環境では、どのトークンも受け付けない", async () => {
    const response = await oneClick(
      await signUnsubscribeToken("user-1", SECRET),
      null,
    );

    expect(response.status).toBe(400);
    expect(mocks.setEmailNotificationEnabled).not.toHaveBeenCalled();
  });
});

describe("GET /unsubscribe/:token/one-click", () => {
  it("止めずに、確かめるページへ送る", async () => {
    const token = await signUnsubscribeToken("user-1", SECRET);

    const response = await request(`/unsubscribe/${token}/one-click`);

    expect(response.status).toBe(307);
    expect(response.headers.get("Location")).toBe(`/unsubscribe/${token}`);
    expect(mocks.setEmailNotificationEnabled).not.toHaveBeenCalled();
  });
});
