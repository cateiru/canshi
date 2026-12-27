// @vitest-environment node

import { beforeEach, describe, expect, it, vi } from "vitest";
import { TEST_D1 } from "@/db/testing/testDb";

const exchangeAppLoginCode = vi.fn();
vi.mock("@/features/auth/application/appLogin", () => ({
  exchangeAppLoginCode: (...args: unknown[]) => exchangeAppLoginCode(...args),
}));

vi.mock("@opennextjs/cloudflare", () => ({
  getCloudflareContext: () => ({ env: { DB: TEST_D1 } }),
}));

const { POST } = await import("./route");

const VALID = {
  grant_type: "authorization_code",
  code: "code-1",
  code_verifier: "dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk",
  redirect_uri: "app.canshi:/login/callback",
};

const post = (body: Record<string, string>) =>
  POST(
    new Request("https://canshi.test/api/app/login/token", {
      method: "POST",
      headers: { "User-Agent": "CANSHI/1.0.0 (iPhone; iOS 26.1)" },
      body: new URLSearchParams(body),
    }),
  );

beforeEach(() => {
  exchangeAppLoginCode.mockReset();
});

describe("POST /api/app/login/token", () => {
  it("OAuth のトークンエンドポイントの形で、セッションのトークンを返す", async () => {
    exchangeAppLoginCode.mockResolvedValue({
      token: "session-token",
      expiresAt: new Date(Date.now() + 60_500),
    });

    const response = await post(VALID);

    expect(response.status).toBe(200);
    expect(response.headers.get("Cache-Control")).toBe("no-store");
    expect(await response.json()).toEqual({
      access_token: "session-token",
      token_type: "Bearer",
      expires_in: 60,
    });
    expect(exchangeAppLoginCode).toHaveBeenCalledWith(
      {
        code: VALID.code,
        codeVerifier: VALID.code_verifier,
        redirectUri: VALID.redirect_uri,
      },
      "CANSHI/1.0.0 (iPhone; iOS 26.1)",
      TEST_D1,
    );
  });

  it("交換できないコードは invalid_grant で断る", async () => {
    exchangeAppLoginCode.mockResolvedValue(null);

    const response = await post(VALID);

    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({ error: "invalid_grant" });
  });

  it("値が揃っていなければ、コードを使わずに断る", async () => {
    const response = await post({ ...VALID, code_verifier: "" });

    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({ error: "invalid_request" });
    expect(exchangeAppLoginCode).not.toHaveBeenCalled();
  });
});
