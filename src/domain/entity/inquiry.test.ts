import { describe, expect, it } from "vitest";
import {
  inquiryClosure,
  inquiryDisplayStatus,
  isAwaitingReply,
  isInquiryClosed,
} from "./inquiry";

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

describe("inquiryDisplayStatus", () => {
  it("終えたお問い合わせは終えた状態、続けているものは最後に送った側で決める", () => {
    expect(
      inquiryDisplayStatus({ status: "open", lastMessageSender: "user" }),
    ).toBe("awaiting");
    expect(
      inquiryDisplayStatus({ status: "open", lastMessageSender: "admin" }),
    ).toBe("replied");
    expect(
      inquiryDisplayStatus({ status: "resolved", lastMessageSender: "user" }),
    ).toBe("resolved");
    expect(
      inquiryDisplayStatus({ status: "closed", lastMessageSender: "admin" }),
    ).toBe("closed");
  });
});

describe("inquiryClosure", () => {
  it("終えたお問い合わせだけ、終えた側と日時を返す", () => {
    const closedAt = new Date("2026-12-11T03:00:00Z");
    expect(
      inquiryClosure({ status: "resolved", closedBy: "admin", closedAt }),
    ).toEqual({ status: "resolved", closedBy: "admin", closedAt });
    expect(
      inquiryClosure({ status: "replied", closedBy: null, closedAt: null }),
    ).toBeNull();
  });
});
