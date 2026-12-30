import { expect, it } from "vitest";
import {
  addDays,
  localDateKey,
  parseDateOnly,
} from "@/domain/notifications/rules/localDate";
import { evaluateHighlightSet } from "@/testing/highlights/evaluateHighlightSet";
import { POOP_TIME_HIGHLIGHTS } from "./times";

const TODAY = "2026-12-22";

/** 1 日に 1 組ずつ、きょうまでの日に割り当てた時刻で記録したねこのカード。なければ undefined */
const evaluate = (...days: string[][]) =>
  evaluateHighlightSet(POOP_TIME_HIGHLIGHTS, {
    today: TODAY,
    sources: {
      poopRecords: days.flatMap((times, index) => {
        const day = addDays(parseDateOnly(TODAY), index + 1 - days.length);
        return times.toSorted().map((time) => ({
          occurredAt: new Date(`${localDateKey(day)}T${time}:00Z`),
          consistency: "normal" as const,
          amount: null,
          color: null,
          hasBlood: false,
          hasForeignObject: false,
        }));
      }),
    },
  })[0];

it("半分以上の記録が入る 2 時間以内の時間帯を伝え、すべての時刻を線に置く", () => {
  expect(
    evaluate(
      ["09:05", "14:30"],
      ["09:30"],
      ["10:05", "17:40"],
      ["09:30", "19:00"],
    ),
  ).toEqual({
    kind: "poopUsualTime",
    group: "habit",
    recordTypes: ["poop"],
    recordedAt: new Date("2026-12-22T19:00:00Z"),
    text: "朝9時から10時ごろが多めです。",
    chart: {
      type: "time",
      times: ["09:05", "09:30", "10:05", "14:30", "17:40", "19:00"],
    },
  });
});

it("記録が 7 回に満たないときと、14 日より前の記録しかないときは出さない", () => {
  const days = Array.from({ length: 7 }, () => ["09:00"]);

  expect(evaluate(...days)?.text).toBe("朝9時ごろが多めです。");
  expect(evaluate(...days.slice(1))).toBe(undefined);
  // いちばん古い記録が、きょうまでの 14 日間に入るときと、入らないとき
  const empty = (count: number) => Array.from({ length: count }, () => []);
  expect(evaluate(...days, ...empty(7))).not.toBe(undefined);
  expect(evaluate(...days, ...empty(8))).toBe(undefined);
});

it("時間帯に入る記録が半分に満たなければ出さない", () => {
  const days = [["09:00"], ["09:10"], ["09:20"], ["09:30"]];

  expect(
    evaluate(...days, ["12:00"], ["15:00"], ["18:00"], ["21:00"])?.text,
  ).toBe("朝9時から9時半ごろが多めです。");
  expect(
    evaluate(...days, ["12:00"], ["15:00"], ["18:00"], ["21:00", "00:00"]),
  ).toBe(undefined);
});

it("記録のある日が 3 日に満たない時間帯は、続けてしただけのこともあるため出さない", () => {
  const others = [["15:00"], ["18:00"], ["21:00"]];

  expect(evaluate(["09:00", "09:10"], ["09:20", "09:30"], ...others)).toBe(
    undefined,
  );
  expect(
    evaluate(["09:00", "09:10"], ["09:20"], ["09:30"], ...others)?.text,
  ).toBe("朝9時から9時半ごろが多めです。");
});

it("記録の数が同じ時間帯が重なるときは、3 日以上にあるほうを選ぶ", () => {
  // 8 時から 9 時までと、9 時から 10 時半までに、4 回ずつある
  const days = [
    ["08:00", "08:05"],
    ["08:00", "09:00"],
  ];
  const later = Array.from({ length: 3 }, () => ["10:30"]);

  expect(evaluate(...days, ...later)?.text).toBe(
    "朝9時から10時半ごろが多めです。",
  );
});

it("半分ずつの時間帯が 2 つあれば、早い順に並べる", () => {
  const days = Array.from({ length: 4 }, () => ["08:00", "19:00", "19:30"]);

  expect(
    evaluate(...days.map(([morning, evening]) => [morning, evening]))?.text,
  ).toBe("朝8時ごろと、夜7時ごろが多めです。");
  expect(evaluate(...days)?.text).toBe("夜7時から7時半ごろが多めです。");
});

it("記録がなければ出さない", () => {
  expect(evaluate()).toBe(undefined);
});
