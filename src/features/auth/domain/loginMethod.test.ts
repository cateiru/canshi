import { describe, expect, it } from "vitest";
import { LOGIN_METHOD, parseLoginMethod } from "./loginMethod";

describe("parseLoginMethod", () => {
  it("メールのコードを選んだときだけ emailCode にする", () => {
    expect(parseLoginMethod("email-code")).toBe(LOGIN_METHOD.emailCode);
  });

  it.each([null, undefined, "", "universal", "google-oauth2", "EMAIL-CODE"])(
    "それ以外（%s）は Auth0 のログイン画面にする",
    (value) => {
      expect(parseLoginMethod(value)).toBe(LOGIN_METHOD.universal);
    },
  );
});
