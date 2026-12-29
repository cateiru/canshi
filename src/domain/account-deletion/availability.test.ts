import { describe, expect, it } from "vitest";
import { canDeleteAccount } from "./availability";

describe("canDeleteAccount", () => {
  it("公開するまでは、管理者だけが使える", () => {
    expect(canDeleteAccount({ role: "admin" })).toBe(true);
    expect(canDeleteAccount({ role: "member" })).toBe(false);
  });
});
