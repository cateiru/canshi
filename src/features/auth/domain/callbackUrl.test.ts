import { describe, expect, it } from "vitest";
import {
  DEFAULT_CALLBACK_URL,
  sanitizeCallbackUrl,
  withCallbackUrl,
} from "./callbackUrl";

describe("sanitizeCallbackUrl", () => {
  it("アプリ内のパスはそのまま返す", () => {
    expect(sanitizeCallbackUrl("/cats/abc?month=2026-10")).toBe(
      "/cats/abc?month=2026-10",
    );
    expect(sanitizeCallbackUrl("/cats/abc#weight")).toBe("/cats/abc#weight");
    // パーセントエンコードされたタブはパスの一部のままで、外部への遷移にはならない
    expect(sanitizeCallbackUrl("/%09/evil.example")).toBe("/%09/evil.example");
  });

  it("家への招待 URL（base64url のトークンを含む）はそのまま返す", () => {
    const path = "/invitations/Ab0-_Zz9xY8wV7uT6sR5qP4oN3mL2kJ1iH0gF9eD8cB";
    expect(sanitizeCallbackUrl(path)).toBe(path);
    expect(sanitizeCallbackUrl(`${path}?from=mail`)).toBe(`${path}?from=mail`);
  });

  it("AI との接続の同意画面の URL はクエリごとそのまま返す", () => {
    // クエリの値に `//` を含む外部の URL があっても、パスではないため外部への遷移にはならない
    const path =
      "/oauth/authorize?response_type=code&client_id=client-1&redirect_uri=https%3A%2F%2Fclient.example.test%2Fcb&state=xyz&code_challenge=abc&code_challenge_method=S256";
    expect(sanitizeCallbackUrl(path)).toBe(path);
  });

  it("ドットセグメントは取り除いたパスを返す", () => {
    expect(sanitizeCallbackUrl("/cats/./abc?month=2026-10")).toBe(
      "/cats/abc?month=2026-10",
    );
    expect(sanitizeCallbackUrl("/cats/x/../abc")).toBe("/cats/abc");
    // 途中の `//` は先頭ではないため、外部への遷移にはならない
    expect(sanitizeCallbackUrl("/cats//abc")).toBe("/cats//abc");
  });

  it.each([
    undefined,
    null,
    "",
    "https://example.com",
    "//example.com",
    "/\\example.com",
    "cats",
    "/login",
    "/login?callbackUrl=%2Fcats",
    // ブラウザは URL のタブ・改行を取り除くため、`//evil.example` として外部へ遷移してしまう
    "/\t/evil.example",
    "/\n/evil.example",
    "/\r/evil.example",
    "/cats\u0000",
    // パスとして解釈すると `/login` になるもの
    "/./login",
    "/cats/../login?callbackUrl=%2F",
    // ドットセグメントを取り除くと `//evil.example`（外部のホスト）になるもの
    "/.//evil.example",
    "/a/..//evil.example",
    "/%2e//evil.example",
    "/%2E%2E//evil.example",
    "/cats/%2e%2e//evil.example/path?x=1#y",
  ])("%j は既定値にする", (value) => {
    expect(sanitizeCallbackUrl(value)).toBe(DEFAULT_CALLBACK_URL);
  });
});

describe("withCallbackUrl", () => {
  it("遷移先をエンコードして callbackUrl に付ける", () => {
    expect(
      withCallbackUrl("/settings/appearance", "/invitations/abc?x=1"),
    ).toBe("/settings/appearance?callbackUrl=%2Finvitations%2Fabc%3Fx%3D1");
  });

  it("既定値のときは付けない", () => {
    expect(withCallbackUrl("/login", DEFAULT_CALLBACK_URL)).toBe("/login");
  });
});
