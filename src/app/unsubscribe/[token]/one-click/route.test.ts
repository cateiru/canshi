// @vitest-environment node

import { beforeEach, describe, expect, it, vi } from "vitest";
import { TEST_D1 } from "@/db/testing/testDb";
import { signUnsubscribeToken } from "@/features/email-notifications/infrastructure/unsubscribeToken";

const SECRET = "test-email-unsubscribe-secret-0123456789";

const mocks = vi.hoisted(() => ({
  env: {} as Partial<Pick<Env, "DB" | "EMAIL_UNSUBSCRIBE_SECRET">>,
  setEmailNotificationEnabled: vi.fn(),
}));
vi.mock("@opennextjs/cloudflare", () => ({
  getCloudflareContext: () => ({ env: mocks.env }),
}));
vi.mock("@/features/email-notifications/application/mutations", () => ({
  setEmailNotificationEnabled: mocks.setEmailNotificationEnabled,
}));

const { GET, POST } = await import("./route");

/** メールのサービスが送る One-Click のリクエスト（RFC 8058 の 8.1） */
function oneClick(token: string) {
  return POST(
    new Request(`https://canshi.example/unsubscribe/${token}/one-click`, {
      method: "POST",
      body: new URLSearchParams({ "List-Unsubscribe": "One-Click" }),
    }),
    { params: Promise.resolve({ token }) },
  );
}

beforeEach(() => {
  mocks.env = { DB: TEST_D1, EMAIL_UNSUBSCRIBE_SECRET: SECRET };
  mocks.setEmailNotificationEnabled.mockReset();
});

describe("POST /unsubscribe/[token]/one-click", () => {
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
    mocks.env = {};

    const response = await oneClick(
      await signUnsubscribeToken("user-1", SECRET),
    );

    expect(response.status).toBe(400);
    expect(mocks.setEmailNotificationEnabled).not.toHaveBeenCalled();
  });
});

describe("GET /unsubscribe/[token]/one-click", () => {
  it("止めずに、確かめるページへ送る", async () => {
    const token = await signUnsubscribeToken("user-1", SECRET);

    await expect(
      GET(new Request("https://canshi.example/"), {
        params: Promise.resolve({ token }),
      }),
    ).rejects.toMatchObject({
      digest: expect.stringContaining(`/unsubscribe/${token};`),
    });
    expect(mocks.setEmailNotificationEnabled).not.toHaveBeenCalled();
  });
});
