import { describe, expect, it } from "vitest";
import { groupRecordsByDate } from "./groupByDate";

const record = (id: string, occurredDate: string) => ({ id, occurredDate });

describe("groupRecordsByDate", () => {
  it("同じ日付が連続する記録を、並び順のまま 1 つのまとまりにする", () => {
    const records = [
      record("a", "2026-09-11"),
      record("b", "2026-09-11"),
      record("c", "2026-09-09"),
    ];

    expect(groupRecordsByDate(records)).toEqual([
      { dateKey: "2026-09-11", records: [records[0], records[1]] },
      { dateKey: "2026-09-09", records: [records[2]] },
    ]);
  });

  it("記録がなければ、まとまりもない", () => {
    expect(groupRecordsByDate([])).toEqual([]);
  });
});
