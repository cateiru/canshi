import { describe, expect, it } from "vitest";
import type {
  HighlightFeedingItem,
  HighlightFeedingRecord,
} from "@/domain/highlights/sources";
import { evaluateHighlightSet } from "@/testing/highlights/evaluateHighlightSet";
import {
  feedingItem,
  feedingRecord,
  UNKNOWN_FEEDING_ITEM,
} from "@/testing/highlights/feedingRecord";
import { FEEDING_MEAL_TIME_HIGHLIGHTS } from "./mealTimes";

const TODAY = "2026-12-22";

const kcal = (estimatedKcal: number) => feedingItem({ estimatedKcal });

/** きのうから `days` 日さかのぼって、毎日 `time` に記録する */
const daily = (
  days: number,
  time: string,
  item: HighlightFeedingItem = feedingItem(),
) =>
  Array.from({ length: days }, (_, index) =>
    feedingRecord(TODAY, index + 1, [item], time),
  );

/** 指定した種類のカード。出ていなければ undefined */
const find = (
  kind: string,
  records: HighlightFeedingRecord[],
  times: string[] = [],
) =>
  evaluateHighlightSet(FEEDING_MEAL_TIME_HIGHLIGHTS, {
    today: TODAY,
    sources: {
      feedingRecords: records,
      feedingSchedules: times.map((time) => ({
        time,
        // 通知をオフにした時間も、ごはんの時間として扱う
        remindIfNotRecorded: false,
      })),
    },
  }).find((highlight) => highlight.kind === kind);

/** すべて残した明細 */
const LEFT_ITEM = feedingItem({
  estimatedIntakeG: 0,
  estimatedKcal: 0,
  leftoverAmount: 60,
});

const MORNING_AND_EVENING = ["19:00", "07:00"];

it("記録がなければ、何も出さない", () => {
  expect(
    evaluateHighlightSet(FEEDING_MEAL_TIME_HIGHLIGHTS, { today: TODAY }),
  ).toEqual([]);
});

describe("ごはんの時間ごとの割合", () => {
  const kind = "feedingMealShare";
  const textOf = (records: HighlightFeedingRecord[], times?: string[]) =>
    find(kind, records, times)?.text;

  it("差が小さければ「ほぼ半分ずつ」とし、時刻の順に並べる", () => {
    expect(
      find(
        kind,
        [...daily(7, "19:20", kcal(96)), ...daily(7, "07:10", kcal(104))],
        MORNING_AND_EVENING,
      ),
    ).toEqual({
      kind,
      group: "habit",
      recordTypes: ["feeding"],
      recordedAt: new Date("2026-12-21T19:20:00Z"),
      text: "朝ごはんと夜ごはんは、ほぼ半分ずつです。",
      chart: {
        type: "share",
        segments: [
          { label: "朝", value: 728, valueText: "52%", isEmphasized: true },
          { label: "夜", value: 672, valueText: "48%", isEmphasized: false },
        ],
      },
    });
  });

  it("差が 10 ポイントを超えたら、いちばん多い時間の割合を出す", () => {
    const evaluate = (evening: number) =>
      textOf(
        [
          ...daily(7, "07:00", kcal(100 - evening)),
          ...daily(7, "19:00", kcal(evening)),
        ],
        MORNING_AND_EVENING,
      );

    expect(evaluate(55)).toBe("朝ごはんと夜ごはんは、ほぼ半分ずつです。");
    expect(evaluate(56)).toBe("カロリーの6割が、夜ごはんです。");
  });

  it("3 つ以上あるときと、同じ呼び方の時間があるとき", () => {
    const records = [
      ...daily(7, "07:00", kcal(35)),
      ...daily(7, "17:00", kcal(33)),
      ...daily(7, "21:00", kcal(32)),
    ];

    expect(find(kind, records, ["07:00", "17:00", "21:00"])).toMatchObject({
      text: "朝ごはんと17:00のごはんと21:00のごはんは、ほぼ3分の1ずつです。",
      chart: {
        segments: [{ label: "朝" }, { label: "17:00" }, { label: "21:00" }],
      },
    });
  });

  it("日付をまたいだ記録も、近いほうの時間に数える", () => {
    expect(
      textOf(
        [...daily(7, "07:00", kcal(50)), ...daily(7, "00:30", kcal(50))],
        MORNING_AND_EVENING,
      ),
    ).toBe("朝ごはんと夜ごはんは、ほぼ半分ずつです。");
  });

  it("ごはんの時間が 1 つだけ・1 つの時間にしか記録がなければ出さない", () => {
    const records = [...daily(7, "07:00"), ...daily(7, "19:00")];

    expect(textOf(records, ["07:00"])).toBe(undefined);
    expect(textOf(records)).toBe(undefined);
    expect(textOf(daily(7, "07:00"), MORNING_AND_EVENING)).toBe(undefined);
  });

  it("量のわかる日が、7 日のうち 5 日以上あるときだけ出す", () => {
    const records = (days: number) => [
      ...daily(days, "07:00"),
      ...daily(days, "19:00"),
    ];
    const unknown = feedingRecord(TODAY, 1, [UNKNOWN_FEEDING_ITEM]);

    expect(textOf(records(5), MORNING_AND_EVENING)).toBeDefined();
    expect(textOf(records(4), MORNING_AND_EVENING)).toBe(undefined);
    expect(textOf([...records(5), unknown], MORNING_AND_EVENING)).toBe(
      undefined,
    );
  });
});

describe("ふだん食べている時刻", () => {
  const kind = "feedingUsualTimes";

  it("朝と夜の 2 つにまとまれば、記録の時刻を並べて出す", () => {
    expect(
      find(kind, [
        ...daily(3, "06:50"),
        ...daily(7, "07:00"),
        ...daily(7, "19:05"),
      ]),
    ).toEqual({
      kind,
      group: "habit",
      recordTypes: ["feeding"],
      recordedAt: new Date("2026-12-21T19:05:00Z"),
      text: "朝7時ごろと、夜7時ごろに食べています。",
      chart: { type: "time", times: ["06:50", "07:00", "19:05"] },
    });
  });

  it("きのうまでの 14 日に、14 回以上の記録があるときだけ出す", () => {
    expect(find(kind, daily(14, "07:30"))?.text).toBe(
      "朝7時半ごろに食べています。",
    );
    expect(find(kind, daily(13, "07:30"))).toBe(undefined);
    // 15 日前と、途中のきょうは数えない
    expect(find(kind, daily(15, "07:30").slice(1))).toBe(undefined);
    expect(
      find(kind, [
        feedingRecord(TODAY, 0, [feedingItem()], "07:30"),
        ...daily(13, "07:30"),
      ]),
    ).toBe(undefined);
  });

  it("量のわからない記録も数える", () => {
    expect(find(kind, daily(14, "07:30", UNKNOWN_FEEDING_ITEM))).toBeDefined();
  });

  it("すべて残した記録は数えない", () => {
    expect(
      find(kind, [
        ...daily(13, "07:30"),
        feedingRecord(TODAY, 14, [LEFT_ITEM], "07:30"),
      ]),
    ).toBe(undefined);
  });

  it("時刻が散らばっていれば出さない", () => {
    const records = Array.from({ length: 14 }, (_, index) =>
      feedingRecord(
        TODAY,
        index + 1,
        [feedingItem()],
        `${String(6 + index).padStart(2, "0")}:00`,
      ),
    );

    expect(find(kind, records)).toBe(undefined);
  });
});

describe("ごはんの時間どおりの回数", () => {
  const kind = "feedingOnTimeCount";
  /** 朝は毎日 7:10。夜の記録を渡す */
  const withEvenings = (...records: HighlightFeedingRecord[]) =>
    find(kind, [...daily(7, "07:10"), ...records], MORNING_AND_EVENING);

  it("7 日の回のうち、前後 30 分以内に記録のある回を数える", () => {
    expect(
      withEvenings(
        ...daily(6, "19:20"),
        feedingRecord(TODAY, 7, [feedingItem()], "20:10"),
      ),
    ).toEqual({
      kind,
      group: "habit",
      recordTypes: ["feeding"],
      recordedAt: new Date("2026-12-21T19:20:00Z"),
      text: "14回のうち13回が、ごはんの時間どおりでした。",
      chart: {
        type: "count",
        filledCount: 13,
        outlinedCount: 1,
        note: "塗りは時間どおり 13回、枠はそれ以外 1回",
      },
    });
  });

  it.each([
    ["18:29", 7],
    ["18:30", 14],
    ["19:30", 14],
    ["19:31", 7],
  ])("夜の記録が %s なら、時間どおりは %d 回", (time, count) => {
    expect(withEvenings(...daily(7, time))?.text).toBe(
      `14回のうち${count}回が、ごはんの時間どおりでした。`,
    );
  });

  it("間のおやつと、記録のない回は数えない", () => {
    expect(withEvenings(...daily(5, "19:00"), ...daily(7, "15:00"))?.text).toBe(
      "14回のうち12回が、ごはんの時間どおりでした。",
    );
    expect(withEvenings(...daily(5, "19:00"))).toMatchObject({
      text: "12回のうち12回が、ごはんの時間どおりでした。",
      chart: { outlinedCount: 0, note: "時間どおり 12回" },
    });
  });

  it("すべて残した記録は、食べた回に数えない", () => {
    expect(
      withEvenings(
        ...daily(5, "19:00"),
        feedingRecord(TODAY, 6, [LEFT_ITEM], "19:00"),
        // 残したあとに、遅れて食べた回
        feedingRecord(TODAY, 7, [LEFT_ITEM], "19:00"),
        feedingRecord(TODAY, 7, [feedingItem()], "21:00"),
      )?.text,
    ).toBe("13回のうち12回が、ごはんの時間どおりでした。");
  });

  it("日付をまたいで食べた記録も、前の日の回と比べる", () => {
    // 23:45 の回を、次の日の 0:10 に記録する
    expect(find(kind, daily(7, "00:10"), ["23:45"])?.text).toBe(
      "6回のうち6回が、ごはんの時間どおりでした。",
    );
  });

  it("ごはんの時間が未設定・記録が 5 日に満たない・時間どおりの回がなければ出さない", () => {
    expect(find(kind, daily(7, "07:00"))).toBe(undefined);
    expect(find(kind, daily(5, "07:00"), ["07:00"])).toBeDefined();
    expect(find(kind, daily(4, "07:00"), ["07:00"])).toBe(undefined);
    expect(find(kind, daily(7, "09:00"), ["07:00"])).toBe(undefined);
  });
});
