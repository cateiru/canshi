import { expect, it } from "vitest";
import { evaluateHighlightSet } from "@/testing/highlights/evaluateHighlightSet";
import { MEMORIAL_HIGHLIGHTS } from "./memorial";

const evaluate = (memorialDate: string | null, adoptedAt: string | null) =>
  evaluateHighlightSet(MEMORIAL_HIGHLIGHTS, {
    today: "2026-12-22",
    cat: { memorialDate, adoptedAt },
  });

it("お迎え日からメモリーへ移した日までの日数を伝える", () => {
  expect(evaluate("2026-11-15", "2023-12-08")).toEqual([
    {
      kind: "memorialDaysTogether",
      group: "milestone",
      recordTypes: ["memorial"],
      recordedAt: new Date("2026-11-15T00:00:00Z"),
      text: "いっしょにいた日は、1,073日です。",
      chart: null,
    },
  ]);
  expect(evaluate("2026-11-15", "2026-11-14")).toMatchObject([
    { text: "いっしょにいた日は、1日です。" },
  ]);
});

it("お迎え日がないとき・同じ日のとき・メモリーへ移していないときは出さない", () => {
  expect(evaluate("2026-11-15", null)).toEqual([]);
  expect(evaluate("2026-11-15", "2026-11-15")).toEqual([]);
  expect(evaluate(null, "2023-12-08")).toEqual([]);
});
