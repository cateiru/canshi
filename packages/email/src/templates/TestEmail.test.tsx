import { describe, expect, it } from "vitest";
import { renderTestEmail } from "./TestEmail";

describe("renderTestEmail", () => {
  it("届き方を伝える文と、配信停止のページへのリンクを載せる", () => {
    const html = renderTestEmail({
      appUrl: "https://canshi.example",
      unsubscribeUrl:
        "https://canshi.example/unsubscribe/header.payload.signature",
    });

    expect(html).toMatch(/^<!DOCTYPE html PUBLIC/);
    expect(html).toContain("テストメール");
    expect(html).toContain(
      "CANSHI からのお知らせは、このメールアドレスにこのように届きます。",
    );
    expect(html).toContain(
      'href="https://canshi.example/unsubscribe/header.payload.signature"',
    );
  });
});
