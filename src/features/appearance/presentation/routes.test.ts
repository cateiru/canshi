// @vitest-environment node
import { describe, expect, it } from "vitest";
import { createTestServer } from "@/server/testing/testServer";
import { defineAppearanceRoutes } from "./routes";

const server = createTestServer(defineAppearanceRoutes, {});

const renew = (cookie?: string) =>
  server.request("/api/cookies/renewal", {
    method: "POST",
    headers: cookie ? { Cookie: cookie } : {},
  });

describe("POST /api/cookies/renewal", () => {
  it("見た目の設定を、ブラウザから読める形で約 400 日付け直す", async () => {
    const response = await renew("canshi-theme=dark; canshi-accent=unknown");

    expect(response.status).toBe(204);
    expect(response.headers.getSetCookie()).toEqual([
      "canshi-theme=dark; Path=/; Max-Age=34560000; SameSite=Lax",
      "canshi-appearance-issued=2; Path=/; Max-Age=34560000; SameSite=Lax",
    ]);
  });

  it("前の版のガイドの Cookie を、今の名前へ移す", async () => {
    const cookies = (
      await renew("canshi-tour=user-1%3Afood")
    ).headers.getSetCookie();

    expect(cookies).toEqual([
      expect.stringMatching(/^canshi-appearance-issued=2; /),
      expect.stringMatching(/^canshi-guide=user-1%3Afood; /),
      expect.stringMatching(/^canshi-tour=; .*Max-Age=0/),
    ]);
  });
});
