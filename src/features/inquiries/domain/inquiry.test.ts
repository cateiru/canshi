import { describe, expect, it } from "vitest";
import { isAwaitingReply, isInquiryClosed } from "./inquiry";

describe("isInquiryClosed", () => {
  it("解決済み・クローズなら終えたものとする", () => {
    expect(isInquiryClosed({ status: "open" })).toBe(false);
    expect(isInquiryClosed({ status: "resolved" })).toBe(true);
    expect(isInquiryClosed({ status: "closed" })).toBe(true);
  });
});

describe("isAwaitingReply", () => {
  it("やりとりを続けていて、最後をユーザーが送ったときだけ返信待ちにする", () => {
    expect(isAwaitingReply({ status: "open", lastMessageSender: "user" })).toBe(
      true,
    );
    expect(
      isAwaitingReply({ status: "open", lastMessageSender: "admin" }),
    ).toBe(false);
    expect(
      isAwaitingReply({ status: "resolved", lastMessageSender: "user" }),
    ).toBe(false);
    expect(
      isAwaitingReply({ status: "closed", lastMessageSender: "user" }),
    ).toBe(false);
  });
});
