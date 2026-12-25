// @vitest-environment node
import { describe, expect, it } from "vitest";
import {
  APP_COMPATIBILITY_PATH,
  MINIMUM_APP_VERSIONS,
} from "@/features/auth/domain/appVersion";
import { isPublicPath } from "@/features/auth/domain/publicPaths";
import { GET } from "./route";

describe("GET /api/app/compatibility", () => {
  it("ログインしていなくても、iOS と Android の対応する最低の版を返す", async () => {
    expect(isPublicPath(APP_COMPATIBILITY_PATH)).toBe(true);
    expect(await GET().json()).toEqual({
      minimumVersion: { ios: expect.any(String), android: expect.any(String) },
    });
  });

  it("最低の版は、数字 3 つの形で書く", () => {
    for (const version of Object.values(MINIMUM_APP_VERSIONS)) {
      expect(version).toMatch(/^\d+\.\d+\.\d+$/);
    }
  });
});
