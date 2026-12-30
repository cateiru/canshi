import { describe, expect, it } from "vitest";
import type { HighlightCleaningTarget } from "@/domain/highlights/sources";
import { cleaningTarget } from "@/testing/highlights/cleaningTarget";
import { evaluateHighlightSet } from "@/testing/highlights/evaluateHighlightSet";
import { CLEANING_SCHEDULE_HIGHLIGHTS } from "./schedule";

const TODAY = "2026-12-22";

/** 掃除の通知をオフにした対象 */
const MUTED = cleaningTarget("オフ", "2026-12-01", { id: "muted" });

const evaluate = (...cleaningTargets: HighlightCleaningTarget[]) =>
  evaluateHighlightSet(CLEANING_SCHEDULE_HIGHLIGHTS, {
    today: TODAY,
    sources: { cleaningTargets },
    settings: { cleaningDue: new Map([[MUTED.id, { isEnabled: false }]]) },
  });

const find = (kind: string, ...targets: HighlightCleaningTarget[]) =>
  evaluate(...targets).find((highlight) => highlight.kind === kind);

/** 一覧の名前と値。強調したものには * を付ける */
const readList = (kind: string, ...targets: HighlightCleaningTarget[]) => {
  const chart = find(kind, ...targets)?.chart;
  return chart?.type === "list"
    ? chart.items.map(
        ({ label, valueText, isEmphasized }) =>
          `${label} ${valueText}${isEmphasized ? "*" : ""}`,
      )
    : null;
};

it("掃除対象がなければ、何も出さない", () => {
  expect(evaluate()).toEqual([]);
});

describe("予定日を過ぎている", () => {
  const kind = "cleaningOverdue";

  it("過ぎた日数と、ほかの対象の予定日までの日数を出す", () => {
    expect(
      find(
        kind,
        cleaningTarget("猫砂", "2026-12-20"),
        cleaningTarget("おしっこシート", "2026-12-22"),
        cleaningTarget("給水器", "2026-12-16"),
      ),
    ).toEqual({
      kind,
      group: "attention",
      recordTypes: ["cleaning"],
      recordedAt: new Date("2026-12-16T20:00:00Z"),
      text: "「給水器」の掃除が、予定日を3日過ぎています。",
      chart: {
        type: "list",
        items: [
          { label: "給水器", valueText: "3日前", isEmphasized: true },
          { label: "猫砂", valueText: "あと1日", isEmphasized: false },
          {
            label: "おしっこシート",
            valueText: "あと3日",
            isEmphasized: false,
          },
        ],
      },
    });
  });

  it("予定日の次の日から 30 日間だけ出す", () => {
    const textOf = (lastDate: string) =>
      find(kind, cleaningTarget("猫砂", lastDate))?.text;

    expect(textOf("2026-12-19")).toBe(undefined);
    expect(textOf("2026-12-18")).toBe(
      "「猫砂」の掃除が、予定日を1日過ぎています。",
    );
    expect(textOf("2026-11-19")).toBe(
      "「猫砂」の掃除が、予定日を30日過ぎています。",
    );
    expect(textOf("2026-11-18")).toBe(undefined);
  });

  it("いくつもあれば、いちばん長く過ぎたものを文にし、過ぎたものをすべて強調する", () => {
    const targets = [
      cleaningTarget("猫砂", "2026-12-18"),
      cleaningTarget("給水器", "2026-12-10"),
      cleaningTarget("食器", "2026-12-19"),
      // 使うのをやめた対象は、一覧にも並べない
      cleaningTarget("昔の対象", "2026-10-01"),
    ];

    expect(find(kind, ...targets)?.text).toBe(
      "「給水器」の掃除が、予定日を9日過ぎています。",
    );
    expect(readList(kind, ...targets)).toEqual([
      "給水器 9日前*",
      "猫砂 1日前*",
      "食器 きょう",
    ]);
  });

  it("月ごとの頻度は、掃除の画面と同じく暦で数え、ない日は次の月に繰り越す", () => {
    const textOf = (lastDate: string, frequencyValue: number) =>
      find(
        kind,
        cleaningTarget("給水器", lastDate, {
          frequencyValue,
          frequencyUnit: "months",
        }),
      )?.text;

    expect(textOf("2026-11-22", 1)).toBe(undefined);
    expect(textOf("2026-11-21", 1)).toBe(
      "「給水器」の掃除が、予定日を1日過ぎています。",
    );
    // 11 月 31 日はないため、12 月 1 日が予定日になる
    expect(textOf("2026-10-31", 1)).toBe(
      "「給水器」の掃除が、予定日を21日過ぎています。",
    );
  });

  it("一覧は 5 つまでにし、同じ名前の対象は、予定日の早いほうだけを並べる", () => {
    expect(
      readList(
        kind,
        cleaningTarget("猫砂", "2026-12-22", { id: "2 階の猫砂" }),
        cleaningTarget("猫砂", "2026-12-16", { id: "1 階の猫砂" }),
        ...["A", "B", "C", "D", "E"].map((name) =>
          cleaningTarget(name, "2026-12-21"),
        ),
      ),
    ).toEqual([
      "猫砂 3日前*",
      "A あと2日",
      "B あと2日",
      "C あと2日",
      "D あと2日",
    ]);
  });

  it("掃除の通知をオフにした対象は、文にも一覧にも出さない", () => {
    expect(find(kind, MUTED)).toBe(undefined);
    expect(readList(kind, MUTED, cleaningTarget("猫砂", "2026-12-18"))).toEqual(
      ["猫砂 1日前*"],
    );
  });
});

describe("予定日が、きょうかあした", () => {
  const kind = "cleaningDue";

  it("きょうが予定日なら、ほかの対象の予定日と一緒に出す", () => {
    expect(
      find(
        kind,
        cleaningTarget("給水器", "2026-12-21", { frequencyValue: 7 }),
        cleaningTarget("猫砂", "2026-12-19"),
        cleaningTarget("おしっこシート", "2026-12-20", { frequencyValue: 5 }),
      ),
    ).toEqual({
      kind,
      group: "milestone",
      recordTypes: ["cleaning"],
      recordedAt: new Date("2026-12-19T20:00:00Z"),
      text: "「猫砂」は、きょうが掃除の予定日です。",
      chart: {
        type: "list",
        items: [
          { label: "猫砂", valueText: "きょう", isEmphasized: true },
          {
            label: "おしっこシート",
            valueText: "12月25日",
            isEmphasized: false,
          },
          { label: "給水器", valueText: "12月28日", isEmphasized: false },
        ],
      },
    });
  });

  it("あしたの分も出し、あさってからは出さない", () => {
    const textOf = (lastDate: string) =>
      find(kind, cleaningTarget("猫砂", lastDate))?.text;

    expect(textOf("2026-12-18")).toBe(undefined);
    expect(textOf("2026-12-20")).toBe("「猫砂」は、あしたが掃除の予定日です。");
    expect(textOf("2026-12-21")).toBe(undefined);
  });

  it("同じ日の対象は名前を並べ、過ぎた対象は一覧に入れない", () => {
    const targets = [
      cleaningTarget("あした", "2026-12-20"),
      cleaningTarget("猫砂", "2026-12-19"),
      cleaningTarget("過ぎた対象", "2026-12-15"),
      cleaningTarget("給水器", "2026-12-21", { frequencyValue: 1 }),
    ];
    const highlight = find(kind, ...targets);

    expect(highlight?.text).toBe(
      "「猫砂」「給水器」は、きょうが掃除の予定日です。",
    );
    expect(highlight?.recordedAt).toEqual(new Date("2026-12-21T20:00:00Z"));
    expect(readList(kind, ...targets)).toEqual([
      "猫砂 きょう*",
      "給水器 きょう*",
      "あした あした",
    ]);
  });

  it("毎日の対象は、きょう掃除したら、あしたの予定日を伝えない", () => {
    const daily = cleaningTarget("おしっこシート", TODAY, {
      frequencyValue: 1,
    });

    expect(find(kind, daily)).toBe(undefined);
    expect(readList(kind, daily, cleaningTarget("猫砂", "2026-12-20"))).toEqual(
      ["猫砂 あした*", "おしっこシート あした"],
    );
  });

  it("掃除の通知をオフにした対象は出さない", () => {
    expect(
      find(kind, { ...MUTED, lastPerformedAt: new Date("2026-12-19") }),
    ).toBe(undefined);
  });
});

describe("記録がない", () => {
  const kind = "cleaningUnrecorded";
  const addedOn = (date: string, name = "おしっこシート") =>
    cleaningTarget(name, null, { createdAt: new Date(`${date}T23:59:00Z`) });

  it("追加してから 7 日たっても記録がなければ、30 日間だけ出す", () => {
    expect(find(kind, addedOn("2026-12-16"))).toBe(undefined);
    expect(find(kind, addedOn("2026-12-15"))).toEqual({
      kind,
      group: "habit",
      recordTypes: ["cleaning"],
      recordedAt: new Date("2026-12-15T23:59:00Z"),
      text: "「おしっこシート」は、まだ掃除の記録がありません。",
      chart: null,
    });
    expect(find(kind, addedOn("2026-11-16"))).toBeDefined();
    expect(find(kind, addedOn("2026-11-15"))).toBe(undefined);
  });

  it("いくつもあれば名前を並べ、記録のある対象は入れない", () => {
    const highlight = find(
      kind,
      addedOn("2026-12-01"),
      { ...addedOn("2026-12-01", "猫砂"), lastPerformedAt: new Date() },
      addedOn("2026-12-10", "給水器"),
    );

    expect(highlight?.text).toBe(
      "「おしっこシート」「給水器」は、まだ掃除の記録がありません。",
    );
    expect(highlight?.recordedAt).toEqual(new Date("2026-12-10T23:59:00Z"));
  });
});
