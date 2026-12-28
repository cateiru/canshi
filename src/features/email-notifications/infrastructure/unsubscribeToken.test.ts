// @vitest-environment node
import { SignJWT, UnsecuredJWT } from "jose";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  DEVELOPMENT_UNSUBSCRIBE_SECRET,
  getUnsubscribeSecret,
  signUnsubscribeToken,
  verifyUnsubscribeToken,
} from "./unsubscribeToken";

const SECRET = "test-email-unsubscribe-secret-0123456789";
const KEY = new TextEncoder().encode(SECRET);

afterEach(() => {
  vi.unstubAllEnvs();
  vi.useRealTimers();
});

describe("getUnsubscribeSecret", () => {
  it("32 文字以上の鍵だけを使う", () => {
    expect(getUnsubscribeSecret({ EMAIL_UNSUBSCRIBE_SECRET: SECRET })).toBe(
      SECRET,
    );
    expect(
      getUnsubscribeSecret({ EMAIL_UNSUBSCRIBE_SECRET: "a".repeat(31) }),
    ).toBeNull();
  });

  it("未設定のとき、開発用の鍵は開発環境だけで使う", () => {
    vi.stubEnv("NODE_ENV", "production");
    expect(getUnsubscribeSecret({})).toBeNull();

    vi.stubEnv("NODE_ENV", "development");
    expect(getUnsubscribeSecret({})).toBe(DEVELOPMENT_UNSUBSCRIBE_SECRET);
  });
});

describe("verifyUnsubscribeToken", () => {
  it("署名したユーザーの ID を返す。古いメールからも止められるよう、時間が経っても使える", async () => {
    const token = await signUnsubscribeToken("user-1", SECRET);
    vi.useFakeTimers({ now: Date.now() + 10 * 365 * 24 * 60 * 60 * 1000 });

    expect(await verifyUnsubscribeToken(token, SECRET)).toBe("user-1");
  });

  it("別の鍵で署名したもの・中身を書き換えたものは使えない", async () => {
    const token = await signUnsubscribeToken("user-1", SECRET);
    const [header, , signature] = token.split(".");
    const payload = btoa(
      JSON.stringify({ sub: "user-2", aud: "email-unsubscribe" }),
    ).replaceAll("=", "");

    expect(await verifyUnsubscribeToken(token, `${SECRET}-other`)).toBeNull();
    expect(
      await verifyUnsubscribeToken(
        [header, payload, signature].join("."),
        SECRET,
      ),
    ).toBeNull();
  });

  it("署名のないもの・ほかの用途のもの・ユーザーのないものは使えない", async () => {
    const unsigned = new UnsecuredJWT()
      .setSubject("user-1")
      .setAudience("email-unsubscribe")
      .encode();
    const otherAudience = await new SignJWT()
      .setProtectedHeader({ alg: "HS256" })
      .setSubject("user-1")
      .setAudience("other")
      .sign(KEY);
    const withoutSubject = await new SignJWT()
      .setProtectedHeader({ alg: "HS256" })
      .setAudience("email-unsubscribe")
      .sign(KEY);

    for (const token of [unsigned, otherAudience, withoutSubject]) {
      expect(await verifyUnsubscribeToken(token, SECRET)).toBeNull();
    }
  });

  it.each(["", "abc", "a.b.c", "%E3%81%82.b.c"])(
    "JWT でないもの（%s）は使えない",
    async (token) => {
      expect(await verifyUnsubscribeToken(token, SECRET)).toBeNull();
    },
  );
});
