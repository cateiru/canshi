import { describe, expect, it } from "vitest";
import { inquiryClosedDescription } from "./labels";

describe("inquiryClosedDescription", () => {
  it("終えた側と状態を書く", () => {
    expect(inquiryClosedDescription("resolved", "user")).toBe(
      "あなたが解決済みにしました",
    );
    expect(inquiryClosedDescription("closed", "admin")).toBe(
      "CANSHI がクローズしました",
    );
  });
});
