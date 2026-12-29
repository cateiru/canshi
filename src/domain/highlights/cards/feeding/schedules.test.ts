import { expect, it } from "vitest";
import type { HighlightSources } from "@/domain/highlights/sources";
import { evaluateHighlightSet } from "@/testing/highlights/evaluateHighlightSet";
import { FEEDING_SCHEDULE_HIGHLIGHTS } from "./schedules";

/** きょうは 2026-12-22。`ats` は記録の日時（`12-20 19:00`）、`now` は今の時刻 */
const evaluate = (
  times: (string | HighlightSources["feedingSchedules"][number])[],
  ats: string[],
  now = "08:00",
) =>
  evaluateHighlightSet(FEEDING_SCHEDULE_HIGHLIGHTS, {
    today: "2026-12-22",
    time: now,
    sources: {
      feedingSchedules: times.map((time) =>
        typeof time === "string" ? { time, remindIfNotRecorded: true } : time,
      ),
      feedingRecords: ats.map((at) => ({
        occurredAt: new Date(`2026-${at.replace(" ", "T")}:00Z`),
        items: [],
      })),
    },
  });

const textOf = (...args: Parameters<typeof evaluate>) =>
  evaluate(...args)[0]?.text;

/** 12 月の `from` 日から `to` 日まで、毎日 `time` に記録する */
const daily = (from: number, to: number, time: string) =>
  Array.from(
    { length: to - from + 1 },
    (_, index) => `12-${String(from + index).padStart(2, "0")} ${time}`,
  );

const MORNING_AND_EVENING = ["19:00", "07:00"];

it("同じ時間の記録が 2 日続けてなければ、日ごとに並べて出す", () => {
  expect(
    evaluate(MORNING_AND_EVENING, [
      ...daily(1, 22, "07:10"),
      ...daily(1, 19, "19:20"),
    ]),
  ).toEqual([
    {
      kind: "feedingMealNotRecorded",
      group: "attention",
      recordTypes: ["feeding"],
      recordedAt: new Date("2026-12-19T19:20:00Z"),
      text: "夜ごはんの記録が、2日続けてありません。",
      chart: {
        type: "list",
        items: [
          {
            label: "12月20日 19:00",
            valueText: "記録なし",
            isEmphasized: true,
          },
          {
            label: "12月21日 19:00",
            valueText: "記録なし",
            isEmphasized: true,
          },
        ],
      },
    },
  ]);
});

it("記録のない日が 1 日だけなら出さず、3 日以上続いたら、その日数を出す", () => {
  const morning = daily(1, 22, "07:10");
  const textWhenLast = (lastDay: number) =>
    textOf(MORNING_AND_EVENING, [...morning, ...daily(1, lastDay, "19:20")]);

  expect(textWhenLast(21)).toBe(undefined);
  expect(textWhenLast(20)).toBe(undefined);
  expect(textWhenLast(18)).toBe("夜ごはんの記録が、3日続けてありません。");
  // 記録のない日のあとに記録があれば、続いていない
  expect(
    textOf(MORNING_AND_EVENING, [
      ...morning,
      ...daily(1, 18, "19:20"),
      "12-21 19:20",
    ]),
  ).toBe(undefined);
});

it("ごはんの時間が未設定・最近の 7 回に 1 つも記録がなければ出さない", () => {
  const morning = daily(1, 22, "07:10");

  expect(evaluate([], morning)).toEqual([]);
  expect(evaluate(MORNING_AND_EVENING, [])).toEqual([]);
  // 夜には食べない猫
  expect(evaluate(MORNING_AND_EVENING, morning)).toEqual([]);
  // 12 月 21 日までの 7 回は、12 月 15 日から
  expect(
    textOf(MORNING_AND_EVENING, [...morning, ...daily(1, 15, "19:20")]),
  ).toBe("夜ごはんの記録が、6日続けてありません。");
  expect(
    textOf(MORNING_AND_EVENING, [...morning, ...daily(1, 14, "19:20")]),
  ).toBe(undefined);
});

it("前後の時間との中間までの記録を、その時間の記録とみなす", () => {
  const records = [...daily(1, 22, "07:10"), ...daily(1, 19, "19:20")];
  const textWith = (at: string) =>
    textOf(MORNING_AND_EVENING, [...records, at]);

  // 7 時と 19 時の中間は、13 時と、翌日の 1 時
  expect(textWith("12-21 12:59")).toBeDefined();
  expect(textWith("12-21 13:00")).toBe(undefined);
  expect(textWith("12-22 00:59")).toBe(undefined);
  expect(textWith("12-22 01:00")).toBeDefined();
});

it("記録とみなす範囲が終わるまで、その回は数えない", () => {
  const records = [...daily(1, 20, "07:10"), ...daily(1, 21, "19:20")];

  // きょうの朝の範囲は 13 時まで
  expect(textOf(MORNING_AND_EVENING, records, "12:59")).toBe(undefined);
  expect(textOf(MORNING_AND_EVENING, records, "13:00")).toBe(
    "朝ごはんの記録が、2日続けてありません。",
  );
  // 時間が 1 つだけなら、範囲は前後 12 時間。23:45 の回は、翌日の 11:45 に終わる
  const late = daily(1, 19, "23:50");
  expect(textOf(["23:45"], late, "11:44")).toBe(undefined);
  expect(textOf(["23:45"], late, "11:45")).toBe(
    "夜ごはんの記録が、2日続けてありません。",
  );
});

it("当てはまる時間がいくつもあれば、いちばん長く続いているものを 1 枚だけ出す", () => {
  const highlights = evaluate(MORNING_AND_EVENING, [
    ...daily(1, 19, "07:10"),
    ...daily(1, 17, "19:20"),
  ]);

  expect(highlights.map(({ text }) => text)).toEqual([
    "夜ごはんの記録が、4日続けてありません。",
  ]);
});

it("記録がないときの通知をオフにした時間は出さないが、範囲を決めるのには使う", () => {
  const evening = { time: "19:00", remindIfNotRecorded: false };
  const morning = { time: "07:00", remindIfNotRecorded: false };

  expect(
    evaluate(
      [morning, evening],
      [...daily(1, 22, "07:10"), ...daily(1, 19, "19:20")],
    ),
  ).toEqual([]);
  // 夜の記録は、朝の記録とみなさない
  expect(
    textOf(
      ["07:00", evening],
      [...daily(1, 19, "07:10"), ...daily(1, 21, "19:20")],
      "13:00",
    ),
  ).toBe("朝ごはんの記録が、3日続けてありません。");
});

it("同じ呼び方の時間が 2 つあれば、時刻で呼ぶ", () => {
  expect(
    textOf(
      ["17:00", "21:00"],
      [...daily(1, 21, "17:00"), ...daily(1, 19, "21:00")],
      "10:00",
    ),
  ).toBe("21:00のごはんの記録が、2日続けてありません。");
});
