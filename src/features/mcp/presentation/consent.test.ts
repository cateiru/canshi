import { describe, expect, it } from "vitest";
import { describeRedirectUri, formatRedirectUri } from "./consent";

describe("describeRedirectUri", () => {
  it("http(s) はホストと URI 全体を返す", () => {
    expect(
      describeRedirectUri("https://chatgpt.com/connector/oauth/callback"),
    ).toEqual({
      host: "chatgpt.com",
      uri: "https://chatgpt.com/connector/oauth/callback",
    });
    expect(describeRedirectUri("http://localhost:6274/oauth/callback")).toEqual(
      {
        host: "localhost:6274",
        uri: "http://localhost:6274/oauth/callback",
      },
    );
  });

  it("ホストに見せかけたユーザー名ではなく、実際のホストを返す", () => {
    expect(
      describeRedirectUri("https://chatgpt.com@attacker.example/callback"),
    ).toEqual({
      host: "attacker.example",
      uri: "https://chatgpt.com@attacker.example/callback",
    });
  });

  it("見た目の似た文字のホストは Punycode で返す", () => {
    // キリル文字の「а」（U+0430）を含むホスト
    expect(describeRedirectUri("https://ch\u0430tgpt.com/callback")).toEqual({
      host: "xn--chtgpt-4nf.com",
      uri: "https://xn--chtgpt-4nf.com/callback",
    });
  });

  it("アプリのスキーム・URL として読めないものは URI 全体をホストとして返す", () => {
    expect(describeRedirectUri("cursor://anysphere.cursor-mcp/oauth")).toEqual({
      host: "cursor://anysphere.cursor-mcp/oauth",
      uri: null,
    });
    expect(describeRedirectUri("not a url")).toEqual({
      host: "not a url",
      uri: null,
    });
  });
});

describe("formatRedirectUri", () => {
  it("http(s) はホスト名だけ、それ以外は URI 全体を返す", () => {
    expect(
      formatRedirectUri("https://chatgpt.com/connector/oauth/callback"),
    ).toBe("chatgpt.com");
    expect(formatRedirectUri("http://localhost:6274/oauth/callback")).toBe(
      "localhost:6274",
    );
    expect(formatRedirectUri("cursor://anysphere.cursor-mcp/oauth")).toBe(
      "cursor://anysphere.cursor-mcp/oauth",
    );
    expect(formatRedirectUri("not a url")).toBe("not a url");
  });
});
