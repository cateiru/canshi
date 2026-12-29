import { expect, it } from "vitest";
import { formatAroundTime } from "./labels";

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
  const [hours, minutes] = time.split(":").map(Number);

  expect(formatAroundTime(hours * 60 + minutes)).toBe(text);
});
