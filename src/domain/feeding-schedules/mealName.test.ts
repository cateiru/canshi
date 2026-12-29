import { expect, it } from "vitest";
import { mealLabelOf, mealNameOf } from "./mealName";

it.each([
  ["03:45", "夜ごはん"],
  ["04:00", "朝ごはん"],
  ["10:45", "朝ごはん"],
  ["11:00", "昼ごはん"],
  ["15:45", "昼ごはん"],
  ["16:00", "夜ごはん"],
  ["00:00", "夜ごはん"],
])("%s のごはんを「%s」と呼ぶ", (time, name) => {
  expect(mealNameOf(time, [time])).toBe(name);
});

it("同じ呼び方の時間がほかにもあれば、時刻で呼ぶ", () => {
  const times = ["21:00", "07:00", "17:00"];

  expect(times.map((time) => mealNameOf(time, times))).toEqual([
    "21:00のごはん",
    "朝ごはん",
    "17:00のごはん",
  ]);
  expect(times.map((time) => mealLabelOf(time, times))).toEqual([
    "21:00",
    "朝",
    "17:00",
  ]);
});
