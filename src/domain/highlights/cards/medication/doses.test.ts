import { describe, expect, it } from "vitest";
import { evaluateHighlightSet } from "@/testing/highlights/evaluateHighlightSet";
import {
  everyDay,
  medicationSources,
} from "@/testing/highlights/medicationSources";
import { MEDICATION_DOSE_HIGHLIGHTS } from "./doses";

/** 火曜日。「この7日」は 12 月 16 日から */
const TODAY = "2026-12-22";
const WEEK_START = "2026-12-16";
/** 記録のある期間の始まり。「この7日」より前から続いている */
const LONG_AGO = "2026-12-08";

const evaluate = (...fixtures: Parameters<typeof medicationSources>) =>
  evaluateHighlightSet(MEDICATION_DOSE_HIGHLIGHTS, {
    today: TODAY,
    sources: medicationSources(...fixtures),
  });

const find = (
  kind: string,
  ...fixtures: Parameters<typeof medicationSources>
) => evaluate(...fixtures).find((highlight) => highlight.kind === kind);

it("投薬の記録がなければ、何も出さない", () => {
  expect(evaluate()).toEqual([]);
  expect(evaluate({ start: LONG_AGO })).toEqual([]);
});

describe("飲ませられなかった", () => {
  const kind = "medicationFailed";

  it("7 日で 2 回以上あれば、曜日に × を付けて出す", () => {
    expect(
      find(kind, {
        start: LONG_AGO,
        failed: ["2026-12-18 08:00", "2026-12-21 20:00"],
      }),
    ).toEqual({
      kind,
      group: "attention",
      recordTypes: ["medicationDose"],
      recordedAt: new Date("2026-12-21T20:00:00Z"),
      hides: [{ kind: "medicationGivenCount" }],
      text: "「飲ませられなかった」が、この7日で2回ありました。",
      chart: {
        type: "weekday",
        days: [
          { date: "2026-12-16", isMarked: false },
          { date: "2026-12-17", isMarked: false },
          { date: "2026-12-18", isMarked: true },
          { date: "2026-12-19", isMarked: false },
          { date: "2026-12-20", isMarked: false },
          { date: "2026-12-21", isMarked: true },
          { date: "2026-12-22", isMarked: false },
        ],
        mark: "cross",
      },
    });
  });

  it("きょうを含む 7 日より前の記録と、あげられた記録は数えない", () => {
    const start = LONG_AGO;

    expect(
      find(kind, { start, failed: [`${WEEK_START} 00:00`, `${TODAY} 23:59`] }),
    ).toBeDefined();
    expect(
      find(kind, {
        start,
        given: [`${TODAY} 08:00`],
        failed: ["2026-12-15 23:59", `${TODAY} 20:00`],
      }),
    ).toBe(undefined);
  });

  it("同じ日の記録も、飲み終えた薬の記録も数える", () => {
    expect(
      find(
        kind,
        { start: LONG_AGO, failed: ["2026-12-20 08:00", "2026-12-20 20:00"] },
        {
          start: LONG_AGO,
          end: "2026-12-20",
          failed: ["2026-12-20 08:00"],
        },
      )?.text,
    ).toBe("「飲ませられなかった」が、この7日で3回ありました。");
  });
});

describe("予定の回数のうち、あげた回数", () => {
  const kind = "medicationGivenCount";
  const twice = ["08:00", "20:00"];

  /** 文と、塗りの数・枠の数・補足 */
  const read = (...fixtures: Parameters<typeof medicationSources>) => {
    const highlight = find(kind, ...fixtures);
    const chart = highlight?.chart;
    return [
      highlight?.text,
      chart?.type === "count"
        ? [chart.filledCount, chart.outlinedCount, chart.note]
        : null,
    ];
  };

  it("1 日の回数と日数から求めた予定の回数と、記録の数を比べる", () => {
    expect(
      find(kind, {
        start: LONG_AGO,
        given: everyDay(LONG_AGO, TODAY, ...twice).filter(
          (at) => at !== "2026-12-19 20:00",
        ),
      }),
    ).toEqual({
      kind,
      group: "habit",
      recordTypes: ["medicationDose"],
      recordedAt: new Date("2026-12-22T20:00:00Z"),
      text: "この7日は、14回のうち13回あげられました。",
      chart: {
        type: "count",
        filledCount: 13,
        outlinedCount: 1,
        note: "塗りはあげた 13回、枠は記録なし 1回",
      },
    });
  });

  it("途中のきょうは、記録のある分だけを予定に数える", () => {
    const given = everyDay(LONG_AGO, "2026-12-21", ...twice);

    expect(read({ start: LONG_AGO, given })).toEqual([
      "この7日は、12回すべてあげられました。",
      [12, 0, "あげた 12回"],
    ]);
    expect(
      read({
        start: LONG_AGO,
        given: [...given, `${TODAY} 08:00`],
        failed: [`${TODAY} 20:00`],
      }),
    ).toEqual([
      "この7日は、14回のうち13回あげられました。",
      [13, 1, "塗りはあげた 13回、枠はあげられなかった 1回"],
    ]);
  });

  it("始めた日も、記録のある分だけを予定に数える", () => {
    const given = [
      "2026-12-19 20:00",
      ...everyDay("2026-12-20", "2026-12-21", ...twice),
    ];

    expect(read({ start: "2026-12-19", given })).toEqual([
      "この7日は、5回すべてあげられました。",
      [5, 0, "あげた 5回"],
    ]);
    // 途中から記録を付け始めた薬は、その日から数える
    expect(read({ start: "2026-12-01", given })[0]).toBe(
      "この7日は、5回すべてあげられました。",
    );
    // 始める日より前の記録は数えない
    expect(
      read({ start: "2026-12-19", given: ["2026-12-18 20:00", ...given] })[0],
    ).toBe("この7日は、5回すべてあげられました。");
  });

  it("始めて 3 日たった薬だけを数える", () => {
    const given = everyDay("2026-12-19", TODAY, ...twice);

    expect(find(kind, { start: "2026-12-19", given })).toBeDefined();
    expect(find(kind, { start: "2026-12-20", given })).toBe(undefined);
  });

  it("1 日の回数より多い記録は、ほかの日のあげ忘れを埋めない", () => {
    expect(
      read({
        start: LONG_AGO,
        given: [
          ...everyDay(LONG_AGO, "2026-12-21", ...twice).filter(
            (at) => at !== "2026-12-19 20:00",
          ),
          "2026-12-20 20:01",
        ],
      })[0],
    ).toBe("この7日は、12回のうち11回あげられました。");
  });

  it("あげられなかった記録と、記録のない回を分ける。後であげられた回は、あげた回とする", () => {
    expect(
      read({
        start: LONG_AGO,
        given: everyDay(LONG_AGO, "2026-12-21", ...twice).filter(
          (at) => !["2026-12-19 20:00", "2026-12-20 20:00"].includes(at),
        ),
        failed: ["2026-12-18 19:00", "2026-12-19 20:00"],
      }),
    ).toEqual([
      "この7日は、12回のうち10回あげられました。",
      [10, 2, "塗りはあげた 10回、枠はあげられなかった 1回と、記録なし 1回"],
    ]);
  });

  it("服用中の薬を合わせて数える。記録のない薬と、服用中でない薬は数えない", () => {
    const given = everyDay(LONG_AGO, "2026-12-21", "08:00");

    expect(
      read(
        { start: LONG_AGO, dosesPerDay: 1, given },
        { start: LONG_AGO, dosesPerDay: 1, end: TODAY, given },
        // 記録のない薬
        { start: LONG_AGO },
        // 飲み終えた薬・手で服薬歴に移した薬・これから始める薬
        { start: LONG_AGO, end: "2026-12-21", given },
        { start: LONG_AGO, archived: TODAY, given },
        { start: "2026-12-23", given },
      )[0],
    ).toBe("この7日は、12回すべてあげられました。");
  });

  it("毎日あげる薬ではなさそうなら、数えない", () => {
    const start = LONG_AGO;
    const everyOtherDay = ["12-17", "12-19", "12-21"].map(
      (day) => `2026-${day} 08:00`,
    );

    // きのうまでの 6 日のうち、記録が 3 日と 4 日
    expect(
      find(kind, {
        start,
        dosesPerDay: 1,
        given: [`${LONG_AGO} 08:00`, ...everyOtherDay, `${TODAY} 08:00`],
      }),
    ).toBe(undefined);
    expect(
      read({
        start,
        dosesPerDay: 1,
        given: [`${LONG_AGO} 08:00`, ...everyOtherDay, "2026-12-18 08:00"],
      })[0],
    ).toBe("この7日は、6回のうち4回あげられました。");
    // 月に 1 回の薬
    expect(
      find(kind, { start, dosesPerDay: 1, given: ["2026-12-18 08:00"] }),
    ).toBe(undefined);
  });

  it("7 日のあいだに、あげた記録がなければ出さない", () => {
    const given = everyDay(LONG_AGO, "2026-12-15", ...twice);

    expect(find(kind, { start: LONG_AGO, given })).toBe(undefined);
    expect(
      find(kind, {
        start: LONG_AGO,
        given,
        failed: everyDay(WEEK_START, TODAY, ...twice),
      }),
    ).toBe(undefined);
  });

  it("四角が多すぎるときは、文だけにする", () => {
    const threeTimes = {
      start: LONG_AGO,
      dosesPerDay: 3,
      given: everyDay(LONG_AGO, TODAY, "08:00", "14:00", "20:00"),
    };

    expect(read(threeTimes, threeTimes)).toEqual([
      "この7日は、42回すべてあげられました。",
      [42, 0, "あげた 42回"],
    ]);
    expect(
      read(threeTimes, threeTimes, {
        start: LONG_AGO,
        dosesPerDay: 1,
        given: everyDay(LONG_AGO, TODAY, "08:00"),
      }),
    ).toEqual(["この7日は、49回すべてあげられました。", null]);
  });
});

describe("ふだんあげている時刻", () => {
  const kind = "medicationUsualTimes";

  it("2 時間以内にまとまる時刻を、記録の時刻と一緒に出す", () => {
    expect(
      find(kind, {
        start: LONG_AGO,
        given: [
          ...everyDay("2026-12-17", "2026-12-21", "08:00", "20:10"),
          "2026-12-16 07:50",
        ],
      }),
    ).toEqual({
      kind,
      group: "habit",
      recordTypes: ["medicationDose"],
      recordedAt: new Date("2026-12-21T20:10:00Z"),
      text: "朝8時ごろと、夜8時ごろにあげています。",
      chart: { type: "time", times: ["07:50", "08:00", "20:10"] },
    });
  });

  it("きのうまでの 14 日に、10 回以上の記録があるときだけ出す", () => {
    const start = "2026-12-01";

    expect(
      find(kind, {
        start,
        given: everyDay("2026-12-08", "2026-12-17", "08:00"),
      })?.text,
    ).toBe("朝8時ごろにあげています。");
    // 15 日前と、途中のきょうは数えない
    expect(
      find(kind, {
        start,
        given: [
          ...everyDay("2026-12-07", "2026-12-16", "08:00"),
          `${TODAY} 08:00`,
        ],
      }),
    ).toBe(undefined);
  });

  it("薬が多くても、記録のある日が 3 日になるまでは出さない", () => {
    const medicationsFrom = (from: string) =>
      Array.from({ length: 3 }, () => ({
        start: from,
        given: everyDay(from, "2026-12-21", "08:00", "20:00"),
      }));

    expect(find(kind, ...medicationsFrom("2026-12-20"))).toBe(undefined);
    expect(find(kind, ...medicationsFrom("2026-12-19"))).toBeDefined();
  });

  it("あげられなかった記録と、服用中でない薬の記録は使わない", () => {
    const ats = everyDay(LONG_AGO, "2026-12-21", "08:00");

    expect(find(kind, { start: LONG_AGO, failed: ats })).toBe(undefined);
    expect(find(kind, { start: LONG_AGO, end: "2026-12-21", given: ats })).toBe(
      undefined,
    );
  });

  it("時刻が散らばっていれば出さない", () => {
    expect(
      find(kind, {
        start: LONG_AGO,
        given: Array.from(
          { length: 12 },
          (_, index) =>
            `2026-12-${String(10 + index).padStart(2, "0")} ${String(6 + index).padStart(2, "0")}:00`,
        ),
      }),
    ).toBe(undefined);
  });
});
