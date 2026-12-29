import { describe, expect, it } from "vitest";
import { resolveTimelineView } from "./timelineView";

const INITIAL = "2026-12-27";

describe("resolveTimelineView", () => {
  it("URL で何も選んでいなければ、初めの日を選ぶ", () => {
    expect(resolveTimelineView({}, INITIAL)).toEqual({
      month: { year: 2026, month: 12 },
      selectedDate: INITIAL,
    });
  });

  it("月だけを選んでいれば、今月でも日は選ばない", () => {
    expect(resolveTimelineView({ ym: "2026-12" }, INITIAL)).toEqual({
      month: { year: 2026, month: 12 },
      selectedDate: null,
    });
  });

  it("月と日を選べる", () => {
    expect(
      resolveTimelineView({ ym: "2024-02", date: "2024-02-29" }, INITIAL),
    ).toEqual({ month: { year: 2024, month: 2 }, selectedDate: "2024-02-29" });
  });

  it.each([
    "2024-03-01",
    "2024-02-30",
    "2024-02-00",
    "2024-02-1",
    "2024-02-1x",
    "2024-02",
    ["2024-02-01", "2024-02-02"],
  ])("ほかの月の日付・正しくない日付（%j）は選ばない", (date) => {
    expect(
      resolveTimelineView({ ym: "2024-02", date }, INITIAL).selectedDate,
    ).toBeNull();
  });

  it("正しくない月は、初めの日の月にする", () => {
    expect(resolveTimelineView({ ym: "2024-13" }, INITIAL)).toEqual({
      month: { year: 2026, month: 12 },
      selectedDate: null,
    });
  });
});
