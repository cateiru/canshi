// @vitest-environment node
import { describe, expect, it } from "vitest";
import { nextScheduledRunAt } from "./schedule";

describe("nextScheduledRunAt", () => {
  it("次の 15 分区切りの時刻を返す", () => {
    expect(
      nextScheduledRunAt(new Date("2026-10-30T03:07:30Z")).toISOString(),
    ).toBe("2026-10-30T03:15:00.000Z");
  });

  it("区切りちょうどの場合は次の回の時刻を返す", () => {
    expect(
      nextScheduledRunAt(new Date("2026-10-30T03:15:00Z")).toISOString(),
    ).toBe("2026-10-30T03:30:00.000Z");
  });

  it("日付をまたぐ場合も次の区切りを返す", () => {
    expect(
      nextScheduledRunAt(new Date("2026-10-30T23:59:59Z")).toISOString(),
    ).toBe("2026-10-31T00:00:00.000Z");
  });
});
