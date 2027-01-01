import { describe, expect, it } from "vitest";
import {
  evaluateFeedingSchedule,
  feedingRecordedUntil,
} from "./feedingSchedule";
import type { FeedingScheduleForRule } from "./types";

function makeSchedule(
  overrides: Partial<FeedingScheduleForRule> = {},
): FeedingScheduleForRule {
  return {
    id: "schedule-1",
    time: "07:00",
    notifyAtTime: true,
    remindIfNotRecorded: true,
    ...overrides,
  };
}

const morning = makeSchedule({ id: "morning", time: "07:00" });
const evening = makeSchedule({ id: "evening", time: "19:00" });

// タイムゾーンは Asia/Tokyo（UTC+9）で判定する。ごはん記録の発生日時は naive UTC
// （日本時間の時計の数字をそのまま UTC として持つ）
function evaluate(
  now: string,
  schedules: FeedingScheduleForRule[],
  recentFeedingAts: string[] = [],
) {
  return evaluateFeedingSchedule(
    "home",
    new Date(now),
    "Asia/Tokyo",
    schedules,
    recentFeedingAts.map((at) => new Date(at)),
  );
}

describe("evaluateFeedingSchedule", () => {
  it("ごはんの時刻になったら、ごはんの時間の通知を返す", () => {
    // 日本時間 2026-09-11 07:00
    const candidates = evaluate("2026-09-10T22:00:00.000Z", [morning, evening]);
    expect(candidates).toEqual([
      {
        householdId: "home",
        kind: "feeding_time",
        referenceId: "morning",
        dedupeKey: "household:home:feeding_time:morning:2026-09-11",
        dueAt: new Date("2026-09-11T07:00:00.000Z"),
        time: "07:00",
        // 範囲は前の時刻との中間から次の時刻まで（判定した時刻では切らない）
        recordWindow: {
          start: new Date("2026-09-11T01:00:00.000Z"),
          end: new Date("2026-09-11T19:00:00.000Z"),
        },
      },
    ]);
  });

  it("ごはんの時刻より前は通知しない", () => {
    // 日本時間 06:45。前の日の 19:00 の回は記録済み
    expect(
      evaluate(
        "2026-09-10T21:45:00.000Z",
        [morning, evening],
        ["2026-09-10T19:10:00.000Z"],
      ),
    ).toEqual([]);
  });

  it("時刻を 1 時間以上過ぎたら、ごはんの時間の通知は出さない（設定した直後に古い通知を出さない）", () => {
    // 日本時間 08:00 はリマインダーに切り替わる
    expect(
      evaluate("2026-09-10T23:00:00.000Z", [morning, evening]).map(
        (c) => c.kind,
      ),
    ).toEqual(["feeding_not_recorded"]);
    // リマインダーをオフにしていれば何も出さない
    expect(
      evaluate("2026-09-10T23:00:00.000Z", [
        { ...morning, remindIfNotRecorded: false },
        evening,
      ]),
    ).toEqual([]);
    // 日本時間 07:45 はまだ出す
    expect(
      evaluate("2026-09-10T22:45:00.000Z", [morning, evening]).map(
        (c) => c.kind,
      ),
    ).toEqual(["feeding_time"]);
  });

  it("時刻の前後の範囲にすでに記録があれば、ごはんの時間の通知は出さない", () => {
    // 日本時間 07:00。06:40 に記録済み
    expect(
      evaluate(
        "2026-09-10T22:00:00.000Z",
        [morning, evening],
        ["2026-09-11T06:40:00.000Z"],
      ),
    ).toEqual([]);
  });

  it("判定する時刻ちょうどの記録があれば、ごはんの時間の通知は出さない", () => {
    // 日本時間 07:00。07:00 に記録済み
    expect(
      evaluate(
        "2026-09-10T22:00:00.000Z",
        [morning, evening],
        ["2026-09-11T07:00:00.000Z"],
      ),
    ).toEqual([]);
  });

  it("判定する時刻に秒未満があっても、その秒の記録を範囲に含める（DB の日時は秒単位）", () => {
    // 日本時間 07:00:00.500。範囲の終わりを 07:00:00.501 にすると、INSERT するときの確認で
    // 07:00:00 に切り捨てられ、07:00:00 の記録が範囲から外れてしまう
    expect(feedingRecordedUntil(new Date("2026-09-11T07:00:00.500Z"))).toEqual(
      new Date("2026-09-11T07:00:01.000Z"),
    );
    expect(
      evaluate(
        "2026-09-10T22:00:00.500Z",
        [morning, evening],
        ["2026-09-11T07:00:00.000Z"],
      ),
    ).toEqual([]);
  });

  it("判定する時刻より後の記録は、ごはんの時間の通知を止めない（先の日時で入力された記録）", () => {
    // 日本時間 07:00。範囲内だがまだ来ていない 08:00 の記録がある
    expect(
      evaluate(
        "2026-09-10T22:00:00.000Z",
        [morning, evening],
        ["2026-09-11T08:00:00.000Z"],
      ).map((c) => c.kind),
    ).toEqual(["feeding_time"]);
    // 日本時間 08:15 には記録の時刻を過ぎているため出さない
    expect(
      evaluate(
        "2026-09-10T23:15:00.000Z",
        [morning, evening],
        ["2026-09-11T08:00:00.000Z"],
      ),
    ).toEqual([]);
  });

  it("前の時刻との中間より前の記録は、範囲内の記録として扱わない", () => {
    // 日本時間 07:00。前の時刻（前日 19:00）との中間は 01:00 で、00:30 の記録は前の回のもの
    expect(
      evaluate(
        "2026-09-10T22:00:00.000Z",
        [morning, evening],
        ["2026-09-11T00:30:00.000Z"],
      ).map((c) => c.kind),
    ).toEqual(["feeding_time"]);
  });

  it("ごはんの時刻の 1 時間後になっても記録がなければ、リマインダーを返す", () => {
    // 日本時間 08:00（07:00 の 1 時間後）
    expect(evaluate("2026-09-10T23:00:00.000Z", [morning, evening])).toEqual([
      {
        householdId: "home",
        kind: "feeding_not_recorded",
        referenceId: "morning",
        dedupeKey: "household:home:feeding_not_recorded:morning:2026-09-11",
        dueAt: new Date("2026-09-11T08:00:00.000Z"),
        time: "07:00",
        reminderCount: 1,
        recordWindow: {
          start: new Date("2026-09-11T01:00:00.000Z"),
          end: new Date("2026-09-11T19:00:00.000Z"),
        },
      },
    ]);
    // 日本時間 07:45 はまだ出さない
    expect(
      evaluate("2026-09-10T22:45:00.000Z", [morning, evening]).map(
        (c) => c.kind,
      ),
    ).toEqual(["feeding_time"]);
  });

  it("範囲内に記録があればリマインダーを出さない", () => {
    // 日本時間 08:00。07:40 に記録済み
    expect(
      evaluate(
        "2026-09-10T23:00:00.000Z",
        [morning, evening],
        ["2026-09-11T07:40:00.000Z"],
      ),
    ).toEqual([]);
  });

  it("判定する時刻ちょうどの記録があれば、リマインダーを出さない", () => {
    // 日本時間 08:00。08:00 に記録済み
    expect(
      evaluate(
        "2026-09-10T23:00:00.000Z",
        [morning, evening],
        ["2026-09-11T08:00:00.000Z"],
      ),
    ).toEqual([]);
  });

  it("リマインダーの時刻から判定する時刻までの記録があれば、リマインダーを出さない", () => {
    // 日本時間 08:10 の実行（ごはんの時間を追加した直後など）。08:05 に記録済みで、
    // 範囲（13:00 まで）の記録のため数える
    expect(
      evaluate(
        "2026-09-10T23:10:00.000Z",
        [morning, evening],
        ["2026-09-11T08:05:00.000Z"],
      ),
    ).toEqual([]);
  });

  it("判定する時刻より後の記録は、リマインダーを止めない（先の日時で入力された記録）", () => {
    // 日本時間 08:00。範囲内だがまだ来ていない 09:00 の記録がある
    expect(
      evaluate(
        "2026-09-10T23:00:00.000Z",
        [morning, evening],
        ["2026-09-11T09:00:00.000Z"],
      ).map((c) => c.kind),
    ).toEqual(["feeding_not_recorded"]);
  });

  it("記録がない間は、次のごはんの時刻の前まで 1 時間ごとにリマインダーを返す", () => {
    // 日本時間 2026-09-11 08:00 から 1 時間ずつ進める
    const hourly = Array.from({ length: 12 }, (_, index) =>
      evaluate(new Date(Date.UTC(2026, 8, 10, 23 + index)).toISOString(), [
        morning,
        evening,
      ]).map((c) => [
        c.referenceId,
        c.kind === "feeding_not_recorded" ? c.reminderCount : c.kind,
        c.dueAt.toISOString().slice(11, 16),
      ]),
    );
    expect(hourly).toEqual([
      ...Array.from({ length: 11 }, (_, index) => [
        ["morning", index + 1, `${String(8 + index).padStart(2, "0")}:00`],
      ]),
      // 19:00 からは、夜の回の通知に切り替わる
      [["evening", "feeding_time", "19:00"]],
    ]);
  });

  it("1 時間の途中では、同じ回のリマインダーを返す（15 分ごとの実行で回を進めない）", () => {
    // 日本時間 09:45
    expect(evaluate("2026-09-11T00:45:00.000Z", [morning, evening])).toEqual([
      expect.objectContaining({
        kind: "feeding_not_recorded",
        reminderCount: 2,
        dueAt: new Date("2026-09-11T09:00:00.000Z"),
        // 何回目でも同じ通知を書き換えるため、dedupe_key は変わらない
        dedupeKey: "household:home:feeding_not_recorded:morning:2026-09-11",
      }),
    ]);
  });

  it("次の時刻との中間より後の記録でも、その回のリマインダーを止める", () => {
    // 日本時間 15:00。中間の 13:00 より後の 14:20 に記録済み
    const records = ["2026-09-11T14:20:00.000Z"];
    expect(
      evaluate("2026-09-11T06:00:00.000Z", [morning, evening], records),
    ).toEqual([]);
    // 次の回の記録としても数えるため、日本時間 19:00 の通知も出さない
    expect(
      evaluate("2026-09-11T10:00:00.000Z", [morning, evening], records),
    ).toEqual([]);
  });

  it("次のごはんの時刻まで 1 時間以下なら、リマインダーは出さない", () => {
    const first = makeSchedule({ id: "first", time: "07:00" });
    const second = makeSchedule({ id: "second", time: "08:00" });
    // 日本時間 07:45 は 07:00 の回、08:00 からは 08:00 の回の通知だけを出す
    expect(
      evaluate("2026-09-10T22:45:00.000Z", [first, second]).map((c) => [
        c.kind,
        c.referenceId,
      ]),
    ).toEqual([["feeding_time", "first"]]);
    expect(
      evaluate("2026-09-10T23:00:00.000Z", [first, second]).map((c) => [
        c.kind,
        c.referenceId,
      ]),
    ).toEqual([["feeding_time", "second"]]);
  });

  it("リマインダーの時刻が翌日になる回は、ごはんの日付で重複を防ぐ", () => {
    const lateNight = makeSchedule({ id: "late", time: "23:30" });
    // 日本時間 2026-09-12 00:30（前日 23:30 の 1 時間後）
    expect(evaluate("2026-09-11T15:30:00.000Z", [morning, lateNight])).toEqual([
      {
        householdId: "home",
        kind: "feeding_not_recorded",
        referenceId: "late",
        dedupeKey: "household:home:feeding_not_recorded:late:2026-09-11",
        dueAt: new Date("2026-09-12T00:30:00.000Z"),
        time: "23:30",
        reminderCount: 1,
        // 範囲は 07:00 と 23:30 の中間の 15:15 から、翌日の 07:00 まで
        recordWindow: {
          start: new Date("2026-09-11T15:15:00.000Z"),
          end: new Date("2026-09-12T07:00:00.000Z"),
        },
      },
    ]);
  });

  it("日付をまたいだ直後でも、前日の時刻の通知を返す", () => {
    const lateNight = makeSchedule({ id: "late", time: "23:30" });
    // 日本時間 2026-09-12 00:15
    expect(evaluate("2026-09-11T15:15:00.000Z", [lateNight])).toEqual([
      expect.objectContaining({
        kind: "feeding_time",
        dedupeKey: "household:home:feeding_time:late:2026-09-11",
      }),
    ]);
  });

  it("時刻が 1 つだけなら、12 時間前から翌日の同じ時刻までを範囲にする", () => {
    // 日本時間 08:00（07:00 の 1 時間後）
    expect(
      evaluate("2026-09-10T23:00:00.000Z", [morning]).map((c) => c.kind),
    ).toEqual(["feeding_not_recorded"]);
    // 前日 19:30 の記録は範囲内（07:00 の 12 時間前の 19:00 以降）
    expect(
      evaluate(
        "2026-09-10T23:00:00.000Z",
        [morning],
        ["2026-09-10T19:30:00.000Z"],
      ),
    ).toEqual([]);
    // 前日 18:30 の記録は範囲外
    expect(
      evaluate(
        "2026-09-10T23:00:00.000Z",
        [morning],
        ["2026-09-10T18:30:00.000Z"],
      ).map((c) => c.kind),
    ).toEqual(["feeding_not_recorded"]);
    // 翌日 06:00 は 23 回目。07:00 からは次の回になる
    expect(evaluate("2026-09-11T21:00:00.000Z", [morning])).toEqual([
      expect.objectContaining({
        reminderCount: 23,
        dedupeKey: "household:home:feeding_not_recorded:morning:2026-09-11",
      }),
    ]);
    expect(
      evaluate("2026-09-11T22:00:00.000Z", [morning]).map((c) => c.dedupeKey),
    ).toEqual(["household:home:feeding_time:morning:2026-09-12"]);
  });

  it("時刻の通知・リマインダーを無効にした時間は、それぞれ出さない", () => {
    expect(
      evaluate("2026-09-10T22:00:00.000Z", [
        { ...morning, notifyAtTime: false },
        evening,
      ]),
    ).toEqual([]);
    expect(
      evaluate("2026-09-10T23:00:00.000Z", [
        { ...morning, remindIfNotRecorded: false },
        evening,
      ]),
    ).toEqual([]);
  });

  it("ごはんの時間がなければ何も返さない", () => {
    expect(evaluate("2026-09-10T22:00:00.000Z", [])).toEqual([]);
  });
});
