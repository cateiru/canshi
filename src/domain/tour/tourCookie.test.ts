import { describe, expect, it } from "vitest";
import {
  encodeTourCookie,
  migratedTourCookies,
  parseTourCookie,
  serializeTourCookie,
} from "./tourCookie";

describe("parseTourCookie", () => {
  it("ログイン中のユーザーの Cookie だけを読む", () => {
    const value = encodeTourCookie("user-1", "food");
    expect(parseTourCookie(value, "user-1")).toBe("food");
    expect(parseTourCookie(value, "user-2")).toBeNull();
  });

  it("ウェルカムモーダルの状態を読む", () => {
    const value = encodeTourCookie("user-1", "welcome");
    expect(parseTourCookie(value, "user-1")).toBe("welcome");
    expect(parseTourCookie(value, "user-2")).toBeNull();
  });

  it("招待 URL から登録したときのウェルカムモーダルの状態を読む", () => {
    const value = encodeTourCookie("user-1", "welcome-invited");
    expect(parseTourCookie(value, "user-1")).toBe("welcome-invited");
    expect(parseTourCookie(value, "user-2")).toBeNull();
  });

  it("ユーザーの ID がない古い形式・知らない値は読まない", () => {
    expect(parseTourCookie("food", "user-1")).toBeNull();
    expect(parseTourCookie("user-1:unknown", "user-1")).toBeNull();
    expect(parseTourCookie(undefined, "user-1")).toBeNull();
  });
});

describe("serializeTourCookie", () => {
  it("30 日残す。null なら消す", () => {
    expect(serializeTourCookie("user-1:food")).toBe(
      "canshi-guide=user-1%3Afood; Path=/; Max-Age=2592000; SameSite=Lax",
    );
    expect(serializeTourCookie(null)).toBe(
      "canshi-guide=; Path=/; Max-Age=0; SameSite=Lax",
    );
  });
});

describe("migratedTourCookies", () => {
  const migrate = (cookies: Record<string, string>) =>
    migratedTourCookies((name) => cookies[name]);

  it("前の版の Cookie を、今の名前へ移す", () => {
    expect(migrate({ "canshi-tour": "user-1:food" })).toEqual([
      serializeTourCookie("user-1:food"),
      "canshi-tour=; Path=/; Max-Age=0",
    ]);
  });

  it("今の Cookie があれば残し、前の版の Cookie だけを消す", () => {
    expect(
      migrate({ "canshi-tour": "user-1:food", "canshi-guide": "user-1:done" }),
    ).toEqual(["canshi-tour=; Path=/; Max-Age=0"]);
  });

  it("前の版の Cookie がなければ、何もしない", () => {
    expect(migrate({ "canshi-guide": "user-1:done" })).toEqual([]);
  });
});
