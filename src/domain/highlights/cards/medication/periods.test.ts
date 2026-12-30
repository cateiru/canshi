import { describe, expect, it } from "vitest";
import { evaluateHighlightSet } from "@/testing/highlights/evaluateHighlightSet";
import {
  everyDay,
  medicationSources,
} from "@/testing/highlights/medicationSources";
import { MEDICATION_PERIOD_HIGHLIGHTS } from "./periods";

const TODAY = "2026-12-22";

const evaluate = (...fixtures: Parameters<typeof medicationSources>) =>
  evaluateHighlightSet(MEDICATION_PERIOD_HIGHLIGHTS, {
    today: TODAY,
    sources: medicationSources(...fixtures),
  });

const find = (
  kind: string,
  ...fixtures: Parameters<typeof medicationSources>
) => evaluate(...fixtures).find((highlight) => highlight.kind === kind);

it("服薬予定がなければ、何も出さない", () => {
  expect(evaluate()).toEqual([]);
});

describe("始めてからの区切り", () => {
  const kind = "medicationStarted";

  it("終了予定日のない薬を始めて、ちょうど 7 日・30 日・100 日の日に出す", () => {
    expect(find(kind, { start: "2026-12-15" })).toEqual({
      kind,
      group: "habit",
      recordTypes: ["medicationDose"],
      recordedAt: new Date("2026-12-15T00:00:00Z"),
      text: "「目薬」を始めて、7日たちました。",
      chart: null,
    });
    expect(find(kind, { start: "2026-11-22" })?.text).toBe(
      "「目薬」を始めて、30日たちました。",
    );
    expect(find(kind, { start: "2026-09-13" })?.text).toBe(
      "「目薬」を始めて、100日たちました。",
    );
    expect(find(kind, { start: "2026-12-14" })).toBe(undefined);
    expect(find(kind, { start: "2026-12-16" })).toBe(undefined);
  });

  it("終了予定日のある薬と、服薬歴に移した薬では出さない", () => {
    expect(find(kind, { start: "2026-12-15", end: "2027-01-31" })).toBe(
      undefined,
    );
    expect(find(kind, { start: "2026-12-15", archived: "2026-12-20" })).toBe(
      undefined,
    );
  });

  it("同じ日に始めた薬は並べ、区切りの日数が違えば、長いほうを出す", () => {
    expect(
      find(
        kind,
        { name: "目薬", start: "2026-12-15" },
        { name: "軟膏", start: "2026-12-15" },
        // 名前が同じ薬は、画面で見分けられない
        { name: "目薬", start: "2026-12-15" },
      )?.text,
    ).toBe("「目薬」「軟膏」を始めて、7日たちました。");
    expect(
      find(
        kind,
        { name: "目薬", start: "2026-12-15" },
        { name: "軟膏", start: "2026-11-22" },
      )?.text,
    ).toBe("「軟膏」を始めて、30日たちました。");
  });
});

describe("もうすぐ終わる", () => {
  const kind = "medicationEndingSoon";

  it("終了予定日まで 3 日になったら、進み具合の線と一緒に出す", () => {
    expect(find(kind, { start: "2026-12-15", end: "2026-12-25" })).toEqual({
      kind,
      group: "milestone",
      recordTypes: ["medicationDose"],
      recordedAt: new Date("2026-12-15T00:00:00Z"),
      text: "「目薬」は、あと3日で終わります。",
      chart: {
        type: "progress",
        startLabel: "12月15日",
        currentLabel: "きょう",
        endLabel: "12月25日",
        progress: 0.7,
      },
    });
    expect(find(kind, { start: "2026-12-15", end: "2026-12-26" })).toBe(
      undefined,
    );
  });

  it("終了予定日の当日は「きょう」と書き、過ぎたら出さない", () => {
    expect(find(kind, { start: "2026-12-15", end: TODAY })).toMatchObject({
      text: "「目薬」は、きょうで終わります。",
      chart: { progress: 1 },
    });
    expect(find(kind, { start: "2026-12-15", end: "2026-12-21" })).toBe(
      undefined,
    );
    // 1 日だけの薬は、線にする長さがない
    expect(find(kind, { start: TODAY, end: TODAY })?.chart).toBeNull();
  });

  it("途中で服薬歴に移した薬・これから始める薬・終了予定日のない薬では出さない", () => {
    expect(
      find(
        kind,
        { start: "2026-12-15", end: "2026-12-25", archived: "2026-12-20" },
        { start: "2026-12-23", end: "2026-12-24" },
        { start: "2026-12-15" },
      ),
    ).toBe(undefined);
  });

  it("いちばん早く終わる薬を伝える。同じ日に終わる薬は並べ、始めた日が違えば線は出さない", () => {
    const eyeDrops = { name: "目薬", start: "2026-12-15", end: "2026-12-24" };
    const later = { name: "軟膏", start: "2026-12-15", end: "2026-12-25" };

    expect(
      find(kind, later, eyeDrops, { ...eyeDrops, name: "整腸剤" }),
    ).toMatchObject({
      text: "「目薬」「整腸剤」は、あと2日で終わります。",
      chart: { startLabel: "12月15日", endLabel: "12月24日" },
    });
    expect(
      find(kind, eyeDrops, {
        ...eyeDrops,
        name: "整腸剤",
        start: "2026-12-18",
      }),
    ).toMatchObject({
      text: "「目薬」「整腸剤」は、あと2日で終わります。",
      chart: null,
    });
  });
});

describe("最後まであげた", () => {
  const kind = "medicationCompleted";
  const name = "整腸剤";
  const period = { name, start: "2026-12-15", end: "2026-12-21" };
  const given = everyDay("2026-12-15", "2026-12-21", "08:00", "20:00");
  const without = (...ats: string[]) => given.filter((at) => !ats.includes(at));

  it("終了予定日まで、毎日 1 日の回数だけあげていれば出す", () => {
    expect(find(kind, { ...period, given })).toEqual({
      kind,
      group: "milestone",
      recordTypes: ["medicationDose"],
      recordedAt: new Date("2026-12-21T20:00:00Z"),
      text: "「整腸剤」を7日間、最後まであげました。",
      chart: {
        type: "count",
        filledCount: 14,
        outlinedCount: 0,
        note: "あげた 14回",
      },
    });
  });

  it("終了予定日の次の日から、7 日間だけ出す", () => {
    const completedOn = (end: string) =>
      find(kind, {
        ...period,
        end,
        given: everyDay(period.start, end, "08:00", "20:00"),
      });

    expect(completedOn(TODAY)).toBe(undefined);
    expect(completedOn("2026-12-16")?.text).toBe(
      "「整腸剤」を2日間、最後まであげました。",
    );
    expect(
      find(kind, {
        name,
        start: "2026-12-10",
        end: "2026-12-15",
        given: everyDay("2026-12-10", "2026-12-15", "08:00", "20:00"),
      }),
    ).toBeDefined();
    expect(
      find(kind, {
        name,
        start: "2026-12-10",
        end: "2026-12-14",
        given: everyDay("2026-12-10", "2026-12-14", "08:00", "20:00"),
      }),
    ).toBe(undefined);
  });

  it("予定の回数に足りない日があれば出さない", () => {
    // 途中の日
    expect(find(kind, { ...period, given: without("2026-12-18 20:00") })).toBe(
      undefined,
    );
    // 途中の日の不足は、ほかの日に多くあげても埋まらない
    expect(
      find(kind, {
        ...period,
        given: [...without("2026-12-18 20:00"), "2026-12-19 12:00"],
      }),
    ).toBe(undefined);
    // 終わりの日
    expect(find(kind, { ...period, given: without("2026-12-21 20:00") })).toBe(
      undefined,
    );
    expect(find(kind, period)).toBe(undefined);
  });

  it("始めた日が 1 日分に足りないときは、終わりの日と合わせて 1 日分あればよい", () => {
    expect(
      find(kind, { ...period, given: without("2026-12-15 08:00") }),
    ).toMatchObject({ chart: { filledCount: 13 } });
    expect(
      find(kind, {
        ...period,
        given: without("2026-12-15 08:00", "2026-12-21 20:00"),
      }),
    ).toMatchObject({ chart: { filledCount: 12 } });
    // 合わせても足りない・どちらかの日に 1 回もない
    expect(
      find(kind, {
        ...period,
        dosesPerDay: 3,
        given: everyDay("2026-12-15", "2026-12-21", "08:00", "14:00", "20:00")
          .slice(2)
          .slice(0, -2),
      }),
    ).toBe(undefined);
    expect(
      find(kind, {
        ...period,
        given: without("2026-12-15 08:00", "2026-12-15 20:00"),
      }),
    ).toBe(undefined);
  });

  it("途中で手で服薬歴に移した薬では出さない。終了予定日より後に移した薬では出す", () => {
    expect(find(kind, { ...period, given, archived: "2026-12-20" })).toBe(
      undefined,
    );
    expect(
      find(kind, { ...period, given, archived: "2026-12-21" }),
    ).toBeDefined();
  });

  it("1 日だけの薬・終了予定日のない薬では出さない", () => {
    expect(find(kind, { ...period, start: period.end, given })).toBe(undefined);
    expect(find(kind, { ...period, end: undefined, given })).toBe(undefined);
  });

  it("同じ期間の薬は並べて回数を合わせ、期間が違えば、後に終わったほうを出す", () => {
    const antibiotic = { ...period, name: "抗生剤", dosesPerDay: 1 };
    const once = everyDay("2026-12-15", "2026-12-21", "08:00");

    expect(
      find(
        kind,
        { ...period, given },
        { ...antibiotic, given: once },
        { ...antibiotic, name: "目薬", end: "2026-12-20", given: once },
      ),
    ).toMatchObject({
      text: "「整腸剤」「抗生剤」を7日間、最後まであげました。",
      chart: { filledCount: 21, note: "あげた 21回" },
    });
    // 同じ期間でも、最後まであげていない薬は並べない
    expect(
      find(
        kind,
        { ...period, given: without("2026-12-18 20:00") },
        { ...antibiotic, given: once },
      )?.text,
    ).toBe("「抗生剤」を7日間、最後まであげました。");
  });
});
