// @vitest-environment node
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  expiredSessionSetCookies,
  readSessionCookies,
  sessionSetCookies,
} from "./sessionCookies";

const HTTPS = "https://canshi.test/cats";
const HTTP = "http://localhost:3000/cats";

const tokens = () => ({
  token: "session-1",
  expiresAt: new Date(Date.now() + 60_500),
  refreshToken: "refresh-1",
  refreshExpiresAt: new Date(Date.now() + 120_500),
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("sessionSetCookies", () => {
  it("https では名前に __Host- を付け、期限までの秒数を渡す", () => {
    expect(sessionSetCookies(tokens(), HTTPS)).toEqual([
      "__Host-canshi-session=session-1; Max-Age=60; Path=/; HttpOnly; Secure; SameSite=Lax",
      "__Host-canshi-refresh=refresh-1; Max-Age=120; Path=/; HttpOnly; Secure; SameSite=Lax",
    ]);
  });

  it("http の開発サーバーでも保存されるよう、__Host- も Secure も付けない", () => {
    vi.stubEnv("NODE_ENV", "development");

    expect(sessionSetCookies(tokens(), HTTP)).toEqual([
      "canshi-session=session-1; Max-Age=60; Path=/; HttpOnly; SameSite=Lax",
      "canshi-refresh=refresh-1; Max-Age=120; Path=/; HttpOnly; SameSite=Lax",
    ]);
  });

  it("本番のビルドでは、http でも Secure を付ける", () => {
    for (const cookie of sessionSetCookies(tokens(), HTTP)) {
      expect(cookie).toContain("; Secure");
      expect(cookie).not.toContain("__Host-");
    }
  });
});

describe("readSessionCookies", () => {
  const read = (url: string, Cookie: string) =>
    readSessionCookies(new Request(url, { headers: { Cookie } }));

  it("付けた Cookie を読む", () => {
    for (const url of [HTTPS, HTTP]) {
      const cookie = sessionSetCookies(tokens(), url)
        .map((value) => value.split(";")[0])
        .join("; ");
      expect(read(url, `other=1; ${cookie}`)).toEqual({
        token: "session-1",
        refreshToken: "refresh-1",
      });
    }
  });

  it("https では、__Host- のない（ほかのところから書き込めた）Cookie を読まない", () => {
    expect(read(HTTPS, "canshi-session=a; canshi-refresh=b")).toEqual({
      token: null,
      refreshToken: null,
    });
  });

  it("消した Cookie・Cookie のないリクエストでは null", () => {
    expect(readSessionCookies(new Request(HTTPS))).toEqual({
      token: null,
      refreshToken: null,
    });
    for (const cookie of expiredSessionSetCookies(HTTPS)) {
      expect(cookie).toMatch(/^__Host-[\w-]+=; Max-Age=0; /);
    }
  });
});
