import { describe, expect, it } from "vitest";
import {
  APP_LOGIN_REDIRECT_URIS,
  appLoginRedirectUrl,
  MAX_APP_STATE_LENGTH,
  parseAppLoginRequest,
  parseAppLoginTokenRequest,
} from "./appLogin";

const [REDIRECT_URI] = APP_LOGIN_REDIRECT_URIS;
const CODE_CHALLENGE = "E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM";
const CODE_VERIFIER = "dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk";

describe("parseAppLoginRequest", () => {
  const valid = {
    redirect_uri: REDIRECT_URI,
    code_challenge: CODE_CHALLENGE,
    code_challenge_method: "S256",
    state: "app-state",
  };

  it("登録した戻り先・S256 の code_challenge・state が揃っていれば読む", () => {
    expect(parseAppLoginRequest(new URLSearchParams(valid))).toEqual({
      redirectUri: REDIRECT_URI,
      codeChallenge: CODE_CHALLENGE,
      state: "app-state",
    });
  });

  it.each([
    ["登録していない戻り先", { redirect_uri: "evil.example:/login/callback" }],
    ["前方が一致するだけの戻り先", { redirect_uri: `${REDIRECT_URI}/evil` }],
    ["クエリを足した戻り先", { redirect_uri: `${REDIRECT_URI}?next=evil` }],
    ["https の戻り先", { redirect_uri: "https://evil.example/callback" }],
    ["plain の PKCE", { code_challenge_method: "plain" }],
    ["短い code_challenge", { code_challenge: "short" }],
    ["空の state", { state: "" }],
    ["長すぎる state", { state: "a".repeat(MAX_APP_STATE_LENGTH + 1) }],
  ])("%sは断る", (_label, override) => {
    expect(
      parseAppLoginRequest(new URLSearchParams({ ...valid, ...override })),
    ).toBeNull();
  });

  it.each(Object.keys(valid))("%s がなければ断る", (name) => {
    const params = new URLSearchParams(valid);
    params.delete(name);
    expect(parseAppLoginRequest(params)).toBeNull();
  });
});

describe("appLoginRedirectUrl", () => {
  it("コードと state を付ける。state はエスケープする", () => {
    expect(
      appLoginRedirectUrl(
        { redirectUri: REDIRECT_URI, state: "a&code=evil" },
        { code: "code-1" },
      ),
    ).toBe(`${REDIRECT_URI}?code=code-1&state=a%26code%3Devil`);
  });
});

describe("parseAppLoginTokenRequest", () => {
  const valid = {
    grant_type: "authorization_code",
    code: "code-1",
    code_verifier: CODE_VERIFIER,
    redirect_uri: REDIRECT_URI,
  };

  it("値が揃っていれば読む", () => {
    expect(parseAppLoginTokenRequest(new URLSearchParams(valid))).toEqual({
      ok: true,
      request: {
        grantType: "authorization_code",
        code: "code-1",
        codeVerifier: CODE_VERIFIER,
        redirectUri: REDIRECT_URI,
      },
    });
  });

  it("リフレッシュトークンを読む。なければ断る", () => {
    const read = (params: Record<string, string>) =>
      parseAppLoginTokenRequest(
        new URLSearchParams({ grant_type: "refresh_token", ...params }),
      );

    expect(read({ refresh_token: "refresh-1" })).toEqual({
      ok: true,
      request: { grantType: "refresh_token", refreshToken: "refresh-1" },
    });
    expect(read({})).toEqual({ ok: false, error: "invalid_request" });
  });

  it("ほかの種類の交換は断る", () => {
    expect(
      parseAppLoginTokenRequest(
        new URLSearchParams({ ...valid, grant_type: "password" }),
      ),
    ).toEqual({ ok: false, error: "unsupported_grant_type" });
  });

  it.each([
    { code: "" },
    { redirect_uri: "" },
    { code_verifier: "" },
    { code_verifier: "short" },
  ])("%o は断る", (override) => {
    expect(
      parseAppLoginTokenRequest(new URLSearchParams({ ...valid, ...override })),
    ).toEqual({ ok: false, error: "invalid_request" });
  });
});
