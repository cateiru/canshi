import { describe, expect, it } from "vitest";
import { canUseEmailNotifications } from "./availability";

describe("canUseEmailNotifications", () => {
  it("公開するまでは、管理者だけが使える", () => {
    expect(canUseEmailNotifications("admin")).toBe(true);
    expect(canUseEmailNotifications("member")).toBe(false);
  });
});
