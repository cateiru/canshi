import { expect, it } from "vitest";
import { parseDateOnly } from "@/domain/notifications/rules/localDate";
import {
  formatAroundTime,
  formatAroundTimeRange,
  formatMonthDayRange,
  formatRestDays,
  truncateText,
} from "./labels";

it.each([
  ["00:00", "夜中0時ごろ"],
  ["03:59", "朝4時ごろ"],
  ["07:14", "朝7時ごろ"],
  ["07:15", "朝7時半ごろ"],
  ["07:45", "朝8時ごろ"],
  ["10:30", "朝10時半ごろ"],
  ["11:00", "昼11時ごろ"],
  ["12:00", "昼12時ごろ"],
  ["13:00", "昼1時ごろ"],
  ["16:00", "夕方4時ごろ"],
  ["18:00", "夜6時ごろ"],
  ["23:30", "夜11時半ごろ"],
  ["23:45", "夜中0時ごろ"],
])("%s を「%s」と表す", (time, text) => {
  expect(formatAroundTime(toMinutes(time))).toBe(text);
});

it.each([
  ["09:05", "10:10", "朝9時から10時ごろ"],
  ["09:15", "09:45", "朝9時半から10時ごろ"],
  ["09:00", "09:14", "朝9時ごろ"],
  ["10:00", "12:00", "朝10時から昼12時ごろ"],
  ["23:10", "00:50", "夜11時から夜中1時ごろ"],
])("%s から %s までを「%s」と表す", (from, to, text) => {
  expect(formatAroundTimeRange(toMinutes(from), toMinutes(to))).toBe(text);
});

it.each([
  ["2026-10-04", "2026-10-10", "10月4日から10日"],
  ["2026-09-28", "2026-10-04", "9月28日から10月4日"],
  ["2025-12-25", "2026-12-10", "12月25日から12月10日"],
])("%s から %s までを「%s」と表す", (from, to, text) => {
  expect(formatMonthDayRange(parseDateOnly(from), parseDateOnly(to))).toBe(
    text,
  );
});

it("長い文章は、見た目の文字の数で切る。絵文字を途中で切らない", () => {
  const family = "👨‍👩‍👧";

  expect(truncateText("こたつ", 3)).toBe("こたつ");
  expect(truncateText("こたつの中", 3)).toBe("こたつ…");
  expect(truncateText(`猫と${family}`, 3)).toBe(`猫と${family}`);
  expect(truncateText(`猫と${family}の家`, 3)).toBe(`猫と${family}…`);
});

function toMinutes(time: string): number {
  const [hours, minutes] = time.split(":").map(Number);
  return hours * 60 + minutes;
}

it("その日までの日数は、当日だけ「きょう」と表す", () => {
  expect([0, 1, 1000].map(formatRestDays)).toEqual([
    "きょう",
    "あと1日",
    "あと1,000日",
  ]);
});
